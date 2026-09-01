"""
Cashier Session — Reconciliation Snapshot Schema
==================================================
Centralised definition for the reconciliation snapshot stored on every
closed CashierSession.  The engine writes this JSON blob atomically
alongside the flat variance fields; the frontend and audit tools read
it as the authoritative close-time truth.

Design goals:
  - One import for both the engine (writer) and the serializer (reader).
  - Tolerates future payment modes without a migration (JSON is open-ended).
  - Keeps the tolerance values that were in effect *at close time* so that
    later policy changes do not retroactively alter historical sessions.
"""

from __future__ import annotations

from dataclasses import dataclass, field, asdict
from decimal import Decimal
from typing import Optional, Dict, Any


@dataclass
class ModeReconciliation:
    """Per-mode reconciliation record."""
    expected: str       # Decimal serialised to str to survive JSON round-trip
    actual: str
    variance: str       # actual - expected
    balanced: bool
    tolerance: str      # the tolerance that was applied at close time


@dataclass
class ReconciliationSnapshot:
    """Complete snapshot written to CashierSession.reconciled_modes."""
    cash: ModeReconciliation
    momo: ModeReconciliation
    bank: ModeReconciliation
    online: Dict[str, str] = field(default_factory=dict)   # display-only, never affects BALANCED

    # Future modes land here without a migration.
    extra: Dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        """Serialise to a plain dict suitable for json.dumps / JSONField."""
        data: Dict[str, Any] = {}
        for mode_name in ("cash", "momo", "bank"):
            mode = getattr(self, mode_name)
            if isinstance(mode, ModeReconciliation):
                data[mode_name] = asdict(mode)
        data["online"] = self.online
        data.update(self.extra)
        return data

    @classmethod
    def from_dict(cls, raw: Dict[str, Any]) -> "ReconciliationSnapshot":
        """Deserialise from a plain dict (JSONField value)."""
        def _mode(name: str) -> ModeReconciliation:
            m = raw.get(name, {})
            return ModeReconciliation(
                expected=m.get("expected", "0.00"),
                actual=m.get("actual", "0.00"),
                variance=m.get("variance", "0.00"),
                balanced=m.get("balanced", False),
                tolerance=m.get("tolerance", "0.00"),
            )

        return cls(
            cash=_mode("cash"),
            momo=_mode("momo"),
            bank=_mode("bank"),
            online=raw.get("online", {}),
            extra={k: v for k, v in raw.items() if k not in ("cash", "momo", "bank", "online")},
        )


# ---------------------------------------------------------------------------
# Build helpers — used by CashierService.close_session()
# ---------------------------------------------------------------------------

def build_mode_reconciliation(
    expected: Decimal,
    actual: Decimal,
    tolerance: Decimal = Decimal("0.00"),
) -> ModeReconciliation:
    """Produce a ModeReconciliation from computed values."""
    variance = actual - expected
    return ModeReconciliation(
        expected=str(expected.quantize(Decimal("0.01"))),
        actual=str(actual.quantize(Decimal("0.01"))),
        variance=str(variance.quantize(Decimal("0.01"))),
        balanced=abs(variance) <= tolerance,
        tolerance=str(tolerance.quantize(Decimal("0.01"))),
    )