import json,sys
sys.path.insert(0, ".")
import django,os
os.environ.setdefault("DJANGO_SETTINGS_MODULE","Website_Portal.settings")
django.setup()
from lessons.views import AILessonPlanView
from lessons.models import CurriculumIndicator
i=CurriculumIndicator.objects.get(code="B5.2.1.1.1")
ex=[str(e).strip() for e in (i.exemplars or []) if str(e).strip()]
cs=i.content_standard; ss=cs.sub_strand; st=ss.strand
v=AILessonPlanView()
single=v._build_deterministic_plan(subject=st.subject,level=st.level,strand=st,sub_strand=ss,content_standard=cs,indicator=i,week_number=1,duration_minutes=60,lesson_number=1,total_lessons=1,target_performance_indicator=None)
cov=v._build_deterministic_coverage_plan(subject=st.subject,level=st.level,strand=st,sub_strand=ss,content_standard=cs,indicator=i,week_number=1,period_minutes=60,exemplars=ex)
print("EXEMPLARS",len(ex))
print("SINGLE_BYTES",len(json.dumps(single)))
print("COVERAGE_BYTES",len(json.dumps(cov)))
