import random
from .models import ReferralLink

def generate_referral_code(user):
    """
    Generates a unique, easy-to-remember referral code based on the user's first name.
    Example: catherine89
    """
    base_name = (user.first_name or "").lower()
    # Keep only alphanumeric characters
    base_name = ''.join(e for e in base_name if e.isalnum())
    
    # Fallback if no first name is provided
    if not base_name:
        base_name = "partner"
        
    code = f"{base_name}{random.randint(10, 999)}"
    
    # Ensure it's globally unique
    while ReferralLink.objects.filter(code=code).exists():
        code = f"{base_name}{random.randint(10, 999)}"
        
    return code
