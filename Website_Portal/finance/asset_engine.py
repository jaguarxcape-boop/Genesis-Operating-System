from django.db import transaction
from django.utils import timezone
from decimal import Decimal
from finance.asset_models import (
    AssetCategory, FixedAsset, AssetDepreciation, AssetTransfer, AssetMaintenance
)
from finance.posting_models import FinancialEvent, FinancialEventType


class AssetService:
    @staticmethod
    def register_asset(asset_data, school):
        """
        Register a new fixed asset and emit an ASSET_ACQUISITION financial event.
        """
        with transaction.atomic():
            asset = FixedAsset.objects.create(
                school=school,
                current_value=asset_data.get('purchase_cost', 0),
                **asset_data
            )

            FinancialEvent.objects.create(
                school=school,
                event_type=FinancialEventType.ASSET_ACQUISITION,
                source_reference=f"ASSET-{asset.id}",
                payload={
                    'asset_id': asset.id,
                    'asset_tag': asset.asset_tag,
                    'purchase_cost': str(asset.purchase_cost),
                    'category_id': asset.category_id,
                }
            )
            return asset

    @staticmethod
    def run_depreciation(school, period_start, period_end):
        """
        Run straight-line depreciation for all active, depreciable assets.
        Creates AssetDepreciation records and emits DEPRECIATION_RUN events.
        """
        with transaction.atomic():
            assets = FixedAsset.objects.filter(
                school=school,
                status=FixedAsset.AssetStatus.ACTIVE,
                category__depreciation_method__in=[
                    AssetCategory.DepreciationMethod.STRAIGHT_LINE,
                    AssetCategory.DepreciationMethod.REDUCING_BALANCE,
                ]
            ).select_related('category')

            records_created = 0
            total_depreciation = Decimal('0.00')

            for asset in assets:
                category = asset.category
                if category.useful_life_years <= 0:
                    continue

                salvage = asset.purchase_cost * (category.salvage_value_percentage / Decimal('100'))
                depreciable_amount = asset.purchase_cost - salvage

                if category.depreciation_method == AssetCategory.DepreciationMethod.STRAIGHT_LINE:
                    # Annual depreciation / 12 for monthly
                    annual_depreciation = depreciable_amount / category.useful_life_years
                    # Calculate months in the period
                    months = max(1, (period_end.year - period_start.year) * 12 + period_end.month - period_start.month)
                    period_depreciation = (annual_depreciation / Decimal('12')) * months
                else:
                    # Reducing balance: rate = 1 - (salvage/cost)^(1/life)
                    # Simplified: use 2/useful_life as rate (double-declining)
                    rate = Decimal('2') / Decimal(str(category.useful_life_years))
                    months = max(1, (period_end.year - period_start.year) * 12 + period_end.month - period_start.month)
                    annual_depreciation = asset.current_value * rate
                    period_depreciation = (annual_depreciation / Decimal('12')) * months

                # Don't depreciate beyond the depreciable amount
                remaining_depreciable = depreciable_amount - asset.accumulated_depreciation
                if remaining_depreciable <= 0:
                    continue
                period_depreciation = min(period_depreciation, remaining_depreciable)
                period_depreciation = period_depreciation.quantize(Decimal('0.01'))

                if period_depreciation <= 0:
                    continue

                new_accumulated = asset.accumulated_depreciation + period_depreciation

                AssetDepreciation.objects.create(
                    school=school,
                    asset=asset,
                    period_start=period_start,
                    period_end=period_end,
                    depreciation_amount=period_depreciation,
                    accumulated_total=new_accumulated,
                )

                asset.accumulated_depreciation = new_accumulated
                asset.current_value = asset.purchase_cost - new_accumulated
                asset.save()

                records_created += 1
                total_depreciation += period_depreciation

            # Emit a single event for the depreciation run
            if records_created > 0:
                FinancialEvent.objects.create(
                    school=school,
                    event_type=FinancialEventType.DEPRECIATION_RUN,
                    source_reference=f"DEPR-{period_start.isoformat()}-{period_end.isoformat()}",
                    payload={
                        'period_start': period_start.isoformat(),
                        'period_end': period_end.isoformat(),
                        'assets_processed': records_created,
                        'total_depreciation': str(total_depreciation),
                    }
                )

            return {
                'assets_processed': records_created,
                'total_depreciation': str(total_depreciation),
            }

    @staticmethod
    def dispose_asset(asset, disposal_amount, disposal_date=None):
        """Dispose of an asset and emit ASSET_DISPOSAL financial event."""
        with transaction.atomic():
            disposal_amount = Decimal(str(disposal_amount))
            asset.status = FixedAsset.AssetStatus.DISPOSED
            asset.disposal_date = disposal_date or timezone.now().date()
            asset.disposal_amount = disposal_amount
            asset.save()

            gain_or_loss = disposal_amount - asset.net_book_value

            FinancialEvent.objects.create(
                school=asset.school,
                event_type=FinancialEventType.ASSET_DISPOSAL,
                source_reference=f"ASSET-DISP-{asset.id}",
                payload={
                    'asset_id': asset.id,
                    'asset_tag': asset.asset_tag,
                    'net_book_value': str(asset.net_book_value),
                    'disposal_amount': str(disposal_amount),
                    'gain_or_loss': str(gain_or_loss),
                }
            )
            return asset

    @staticmethod
    def transfer_asset(asset, to_custodian, to_location, reason=''):
        """Transfer asset custody and/or location."""
        with transaction.atomic():
            transfer = AssetTransfer.objects.create(
                school=asset.school,
                asset=asset,
                from_custodian=asset.custodian,
                to_custodian=to_custodian,
                from_location=asset.location,
                to_location=to_location,
                transfer_date=timezone.now().date(),
                reason=reason,
            )

            asset.custodian = to_custodian
            asset.location = to_location
            asset.save()

            return transfer
