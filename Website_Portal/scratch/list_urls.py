import os
import django
from django.urls import get_resolver

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

resolver = get_resolver()
for ns, (url_prefix, ns_resolver) in resolver.namespace_dict.items():
    print(f"Namespace: {ns}")
    for name in ns_resolver.reverse_dict.keys():
        if isinstance(name, str):
            print(f"  {ns}:{name}")
