from django import template
from django.utils.safestring import mark_safe

from blog.markdown_renderer import render_markdown_to_html

register = template.Library()


@register.filter(name='render_markdown')
def render_markdown(value):
    return mark_safe(render_markdown_to_html(value))
