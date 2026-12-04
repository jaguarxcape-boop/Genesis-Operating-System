from rest_framework import generics, serializers
from rest_framework.permissions import AllowAny

from .models import FeaturedBadge


class FeaturedBadgeQuerySerializer(serializers.Serializer):
    site = serializers.ChoiceField(
        choices=FeaturedBadge.SiteChoices.choices,
        required=False,
        default=FeaturedBadge.SiteChoices.AI_COACH,
    )
    placement = serializers.ChoiceField(
        choices=FeaturedBadge.PlacementChoices.choices,
        required=False,
        default=FeaturedBadge.PlacementChoices.HOMEPAGE,
    )


class FeaturedBadgeSerializer(serializers.ModelSerializer):
    class Meta:
        model = FeaturedBadge
        fields = ["id", "provider_name", "image_url", "destination_url", "alt_text"]
        read_only_fields = fields


class FeaturedBadgeListView(generics.ListAPIView):
    permission_classes = [AllowAny]
    serializer_class = FeaturedBadgeSerializer
    pagination_class = None

    def get_queryset(self):
        query = FeaturedBadgeQuerySerializer(data=self.request.query_params)
        query.is_valid(raise_exception=True)
        return FeaturedBadge.objects.filter(
            site=query.validated_data["site"],
            placement=query.validated_data["placement"],
            is_published=True,
        )
