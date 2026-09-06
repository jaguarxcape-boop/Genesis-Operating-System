import logging
import hashlib
import json
from django.db.models import Avg
from portal.services.ai_service import AIService
from .models import MockResult
from academics.models import GradeResult

logger = logging.getLogger('portal')


def score_to_stanine(score):
    """
    Standard WAEC Stanine conversion (1 to 9).
    1: 80-100 (Distinction)
    2: 70-79  (Distinction)
    3: 65-69  (Credit)
    4: 60-64  (Credit)
    5: 55-59  (Credit)
    6: 50-54  (Credit)
    7: 45-49  (Pass)
    8: 40-44  (Pass)
    9: 0-39   (Needs Attention)
    """
    try:
        val = float(score)
    except (ValueError, TypeError):
        return 9
    if val >= 80:
        return 1
    elif val >= 70:
        return 2
    elif val >= 65:
        return 3
    elif val >= 60:
        return 4
    elif val >= 55:
        return 5
    elif val >= 50:
        return 6
    elif val >= 45:
        return 7
    elif val >= 40:
        return 8
    else:
        return 9


def compute_student_exam_analytics(student, include_ai_coach=True):
    """
    Computes comprehensive exam analytics for a student:
    - Stanines & Best-6 Aggregate (WAEC / BECE placement standards)
    - Readiness Tier (Category A / B / C / Remedial)
    - Core Gatekeeper status (English, Math, Science, Social Studies)
    - Subject Velocity & Trajectory (Surging, Steady, Backsliding)
    - Targeted Study Interventions & Prescriptions
    - Personalized AI Coach Synthesis
    """
    student_results = MockResult.objects.filter(student=student).select_related('mock_exam', 'subject').order_by('mock_exam__date_conducted', 'mock_exam__created_at')
    
    # Fallback to terminal GradeResults if no mock exams exist yet
    using_terminal_fallback = False
    if not student_results.exists():
        terminal_grades = GradeResult.objects.filter(
            student=student,
            entry_status=GradeResult.EntryStatus.COMPLETE,
            term__results_released=True
        ).select_related('term__year', 'subject').order_by('term__year__starts_at', 'term__id')
        
        if not terminal_grades.exists():
            return {
                'student_name': student.user.get_full_name(),
                'admission_number': student.admission_number,
                'overall_average': 0,
                'total_assessments': 0,
                'assessment_type': 'None',
                'best_subject': 'N/A',
                'weakest_subject': 'N/A',
                'aggregate_best6': None,
                'readiness_tier': 'No Data Available',
                'core_gatekeeper': {},
                'velocity_indicators': {},
                'interventions': [],
                'subjects': [],
                'performance': {},
                'ai_coach': {
                    'title': 'Welcome to Academic Analytics',
                    'summary': 'Your academic analytics and BECE/WASSCE readiness insights will appear here once your first examination or mock results are recorded.',
                    'key_priorities': ['Attend class consistently', 'Prepare early for upcoming assessments']
                }
            }
        
        using_terminal_fallback = True
        return _compute_terminal_fallback_analytics(student, terminal_grades, include_ai_coach)

    mock_ids = list(student_results.values_list('mock_exam_id', flat=True).distinct())
    
    class_averages = MockResult.objects.filter(
        mock_exam_id__in=mock_ids
    ).values('mock_exam_id', 'subject_id').annotate(avg_score=Avg('score'))
    
    avg_map = {(a['mock_exam_id'], a['subject_id']): a['avg_score'] for a in class_averages}
    
    performance = {}
    subject_scores = {}
    
    for res in student_results:
        sub_name = res.subject.name
        if sub_name not in performance:
            performance[sub_name] = []
            subject_scores[sub_name] = []
            
        class_avg = avg_map.get((res.mock_exam_id, res.subject.id), 0)
        
        performance[sub_name].append({
            'mock_id': res.mock_exam_id,
            'mock_name': res.mock_exam.name,
            'date': str(res.mock_exam.date_conducted) if res.mock_exam.date_conducted else None,
            'score': float(res.score),
            'grade': res.grade or str(score_to_stanine(res.score)),
            'stanine': score_to_stanine(res.score),
            'class_average': round(float(class_avg), 1) if class_avg is not None else None
        })
        
        subject_scores[sub_name].append(float(res.score))
        
    total_scores = [float(res.score) for res in student_results]
    overall_average = round(sum(total_scores) / len(total_scores), 1) if total_scores else 0
    total_mocks = len(mock_ids)
    
    subject_averages = {}
    for sub_name, scores in subject_scores.items():
        subject_averages[sub_name] = sum(scores) / len(scores)
        
    best_subject = max(subject_averages, key=subject_averages.get) if subject_averages else 'N/A'
    weakest_subject = min(subject_averages, key=subject_averages.get) if subject_averages else 'N/A'

    # BECE / WASSCE BEST 6 AGGREGATE & STANINE COMPUTATION
    CORE_KEYWORDS = ['english', 'mathematics', 'math', 'science', 'integrated science', 'social studies']
    
    latest_results_by_sub = {}
    for sub_name, recs in performance.items():
        if recs:
            latest_results_by_sub[sub_name] = recs[-1]
            
    core_subjects = {}
    elective_subjects = {}
    
    for sub_name, rec in latest_results_by_sub.items():
        clean_sub = sub_name.lower().strip()
        is_core = any(kw in clean_sub for kw in CORE_KEYWORDS)
        stanine = rec.get('stanine') or score_to_stanine(rec['score'])
        
        if is_core:
            core_subjects[sub_name] = {
                'score': rec['score'],
                'stanine': stanine,
                'grade': rec['grade']
            }
        else:
            elective_subjects[sub_name] = {
                'score': rec['score'],
                'stanine': stanine,
                'grade': rec['grade']
            }
            
    core_stanines = [item['stanine'] for item in core_subjects.values()]
    elective_stanines = sorted([item['stanine'] for item in elective_subjects.values()])
    best_2_electives = elective_stanines[:2]
    
    total_aggregate = sum(core_stanines) + sum(best_2_electives) if (core_stanines or best_2_electives) else None
    
    # Readiness Tier (Indicative practice simulation — never guarantees final placement)
    if total_aggregate is not None:
        if total_aggregate <= 12:
            readiness_tier = 'Promising Foundation (Indicative Cat. A Range)'
        elif total_aggregate <= 24:
            readiness_tier = 'Competitive Benchmark (Indicative Cat. B Range)'
        elif total_aggregate <= 36:
            readiness_tier = 'Vulnerable Standing (Targeted Remedial Required)'
        else:
            readiness_tier = 'Critical Deficit (Immediate Intervention Required)'
    else:
        readiness_tier = 'Incomplete Assessment Data'

    # Core Subjects Qualifying Status
    core_gatekeeper = {}
    for sub_name, info in core_subjects.items():
        st = info['stanine']
        sc = info['score']
        if st <= 2:
            status_label = 'Distinction'
        elif st <= 6:
            status_label = 'Credit'
        elif st <= 8:
            status_label = 'Pass'
        else:
            status_label = 'Needs Attention'

        core_gatekeeper[sub_name] = {
            'score': sc,
            'stanine': st,
            'grade': info['grade'],
            'status': status_label
        }

    # Velocity indicators
    velocity_indicators = {}
    for sub_name, recs in performance.items():
        if len(recs) >= 2:
            delta = round(recs[-1]['score'] - recs[-2]['score'], 1)
            trend_status = 'Surging' if delta >= 5 else ('Backsliding' if delta <= -5 else 'Steady')
        else:
            delta = 0
            trend_status = 'Baseline'
        velocity_indicators[sub_name] = {
            'delta': delta,
            'status': trend_status
        }

    # Interventions
    interventions = _build_interventions(core_gatekeeper, velocity_indicators, total_aggregate)

    # AI Performance Coach Narrative with Cache & Change Detection
    fingerprint_payload = {
        'total_assessments': total_mocks,
        'overall_average': overall_average,
        'aggregate_best6': total_aggregate,
        'readiness_tier': readiness_tier,
        'core_gatekeeper': core_gatekeeper,
        'performance': performance,
    }
    ai_status = _get_student_ai_cache_and_check(
        student=student,
        fingerprint_payload=fingerprint_payload,
        include_ai_coach=include_ai_coach,
        student_name=student.user.first_name or student.user.username,
        overall_avg=overall_average,
        aggregate=total_aggregate,
        readiness_tier=readiness_tier,
        core_gatekeeper=core_gatekeeper,
        best_subject=best_subject,
        weakest_subject=weakest_subject,
        velocity=velocity_indicators
    )

    return {
        'student_name': student.user.get_full_name(),
        'admission_number': student.admission_number,
        'overall_average': overall_average,
        'total_assessments': total_mocks,
        'assessment_type': 'Mock Examinations',
        'best_subject': best_subject,
        'weakest_subject': weakest_subject,
        'aggregate_best6': total_aggregate,
        'readiness_tier': readiness_tier,
        'core_gatekeeper': core_gatekeeper,
        'velocity_indicators': velocity_indicators,
        'interventions': interventions,
        'subjects': sorted(list(performance.keys())),
        'performance': performance,
        'ai_coach': ai_status['ai_coach'],
        'ai_cached': ai_status['ai_cached'],
        'has_changed': ai_status['has_changed'],
        'cache_message': ai_status['cache_message'],
        'data_fingerprint': ai_status['fingerprint'],
    }


def _compute_terminal_fallback_analytics(student, terminal_grades, include_ai_coach):
    """
    Computes readiness metrics from terminal GradeResults when no mock exams are present yet.
    """
    performance = {}
    subject_scores = {}
    
    for g in terminal_grades:
        sub_name = g.subject.name
        score_val = float(g.total_score) if g.total_score is not None else 0.0
        
        if sub_name not in performance:
            performance[sub_name] = []
            subject_scores[sub_name] = []
            
        stanine = score_to_stanine(score_val)
        performance[sub_name].append({
            'mock_id': g.term_id,
            'mock_name': f"{g.term.year.year} - {g.term.get_term_display()}",
            'date': str(g.term.ends_at) if g.term and g.term.ends_at else None,
            'score': score_val,
            'grade': g.grade_letter or str(stanine),
            'stanine': stanine,
            'class_average': None
        })
        subject_scores[sub_name].append(score_val)
        
    all_scores = [s for scores in subject_scores.values() for s in scores]
    overall_avg = round(sum(all_scores) / len(all_scores), 1) if all_scores else 0
    
    subject_averages = {sub: round(sum(sc) / len(sc), 1) for sub, sc in subject_scores.items()}
    best_subject = max(subject_averages, key=subject_averages.get) if subject_averages else 'N/A'
    weakest_subject = min(subject_averages, key=subject_averages.get) if subject_averages else 'N/A'
    
    CORE_KEYWORDS = ['english', 'mathematics', 'math', 'science', 'integrated science', 'social studies']
    core_subjects = {}
    elective_subjects = {}
    
    for sub_name, recs in performance.items():
        latest = recs[-1]
        clean_sub = sub_name.lower().strip()
        is_core = any(kw in clean_sub for kw in CORE_KEYWORDS)
        if is_core:
            core_subjects[sub_name] = latest
        else:
            elective_subjects[sub_name] = latest
            
    core_stanines = [item['stanine'] for item in core_subjects.values()]
    elective_stanines = sorted([item['stanine'] for item in elective_subjects.values()])
    best_2_electives = elective_stanines[:2]
    
    total_aggregate = sum(core_stanines) + sum(best_2_electives) if (core_stanines or best_2_electives) else None
    
    if total_aggregate is not None:
        if total_aggregate <= 12:
            readiness_tier = 'Promising Foundation (Indicative Cat. A Range)'
        elif total_aggregate <= 24:
            readiness_tier = 'Competitive Benchmark (Indicative Cat. B Range)'
        elif total_aggregate <= 36:
            readiness_tier = 'Vulnerable Standing (Targeted Remedial Required)'
        else:
            readiness_tier = 'Critical Deficit (Immediate Intervention Required)'
    else:
        readiness_tier = 'Incomplete Assessment Data'

    core_gatekeeper = {}
    for sub_name, info in core_subjects.items():
        st = info['stanine']
        sc = info['score']
        status_label = 'Distinction' if st <= 2 else ('Credit' if st <= 6 else ('Pass' if st <= 8 else 'Needs Attention'))
        core_gatekeeper[sub_name] = {
            'score': sc,
            'stanine': st,
            'grade': info['grade'],
            'status': status_label
        }

    velocity_indicators = {}
    for sub_name, recs in performance.items():
        if len(recs) >= 2:
            delta = round(recs[-1]['score'] - recs[-2]['score'], 1)
            trend_status = 'Surging' if delta >= 5 else ('Backsliding' if delta <= -5 else 'Steady')
        else:
            delta = 0
            trend_status = 'Baseline'
        velocity_indicators[sub_name] = {'delta': delta, 'status': trend_status}

    interventions = _build_interventions(core_gatekeeper, velocity_indicators, total_aggregate)

    total_terminal_terms = len(terminal_grades.values('term_id').distinct())
    fingerprint_payload = {
        'total_assessments': total_terminal_terms,
        'overall_average': overall_avg,
        'aggregate_best6': total_aggregate,
        'readiness_tier': readiness_tier,
        'core_gatekeeper': core_gatekeeper,
        'performance': performance,
    }
    ai_status = _get_student_ai_cache_and_check(
        student=student,
        fingerprint_payload=fingerprint_payload,
        include_ai_coach=include_ai_coach,
        student_name=student.user.first_name or student.user.username,
        overall_avg=overall_avg,
        aggregate=total_aggregate,
        readiness_tier=readiness_tier,
        core_gatekeeper=core_gatekeeper,
        best_subject=best_subject,
        weakest_subject=weakest_subject,
        velocity=velocity_indicators
    )

    return {
        'student_name': student.user.get_full_name(),
        'admission_number': student.admission_number,
        'overall_average': overall_avg,
        'total_assessments': total_terminal_terms,
        'assessment_type': 'Terminal Assessment Records',
        'best_subject': best_subject,
        'weakest_subject': weakest_subject,
        'aggregate_best6': total_aggregate,
        'readiness_tier': readiness_tier,
        'core_gatekeeper': core_gatekeeper,
        'velocity_indicators': velocity_indicators,
        'interventions': interventions,
        'subjects': sorted(list(performance.keys())),
        'performance': performance,
        'ai_coach': ai_status['ai_coach'],
        'ai_cached': ai_status['ai_cached'],
        'has_changed': ai_status['has_changed'],
        'cache_message': ai_status['cache_message'],
        'data_fingerprint': ai_status['fingerprint'],
    }


def _build_interventions(core_gatekeeper, velocity_indicators, total_aggregate):
    interventions = []
    for sub_name, cg in core_gatekeeper.items():
        if cg['status'] in ('Needs Attention', 'Pass'):
            clean_name = sub_name.lower().strip()
            if 'math' in clean_name:
                desc = f"Current mark is {cg['score']}% (Grade {cg['stanine']}). To reach the Credit benchmark (Grade 6 or better) required for placement, prioritize daily past question practice in algebra and core arithmetic."
            elif 'science' in clean_name:
                desc = f"Current mark is {cg['score']}% (Grade {cg['stanine']}). Focus revision on scientific definitions, experimental setups, and biological diagrams."
            elif 'english' in clean_name:
                desc = f"Current mark is {cg['score']}% (Grade {cg['stanine']}). Concentrate on essay outlines, reading comprehension, and grammar mechanics."
            elif 'social' in clean_name:
                desc = f"Current mark is {cg['score']}% (Grade {cg['stanine']}). Reinforce key environmental, history, and governance topics with structured essay points."
            else:
                desc = f"Current mark is {cg['score']}% (Grade {cg['stanine']}). Remedial review and focused past paper drills are recommended."

            severity = 'high' if cg['stanine'] >= 9 else 'medium'
            interventions.append({
                'type': 'CRITICAL_CORE',
                'title': f"Priority Revision: {sub_name}",
                'description': desc,
                'severity': severity
            })
            
    for sub_name, vel in velocity_indicators.items():
        if vel['status'] == 'Backsliding':
            interventions.append({
                'type': 'DECLINE_ALERT',
                'title': f"Score Decline: {sub_name}",
                'description': f"Score dropped by {abs(vel['delta'])}% relative to the preceding assessment. Review missed questions to identify concept gaps.",
                'severity': 'medium'
            })
        elif vel['status'] == 'Surging':
            interventions.append({
                'type': 'POSITIVE_VELOCITY',
                'title': f"Encouraging Progress: {sub_name}",
                'description': f"Score improved by +{vel['delta']}%. This is positive momentum, but requires continuous practice to solidify as a reliable standard.",
                'severity': 'low'
            })
            
    if not interventions and total_aggregate and total_aggregate <= 15:
        interventions.append({
            'type': 'HONORS',
            'title': "Solid Practice Foundation",
            'description': "Strong results across current practice modules. Do not become complacent: real examination conditions vary. Continue timed drills and past-question revision up to exam day.",
            'severity': 'low'
        })

    return interventions


def _generate_ai_coach_note(student_name, overall_avg, aggregate, readiness_tier, core_gatekeeper, best_subject, weakest_subject, velocity):
    """
    Generates an encouraging, realistic coach narrative for the student using AIService.
    CRITICAL PRINCIPLE: Never breed false certainty or complacency.
    Mock exams are preparatory practice snapshots, NOT final guarantees.
    """
    surging_subs = [s for s, v in velocity.items() if v['status'] == 'Surging']
    lagging_subs = [s for s, v in velocity.items() if v['status'] == 'Backsliding']
    gatekeeper_needs_work = [s for s, g in core_gatekeeper.items() if g['status'] in ('Needs Attention', 'Pass')]
    
    # Simple, friendly fallback default
    agg_str = f"Aggregate {aggregate}" if aggregate else f"{overall_avg}% overall"
    if gatekeeper_needs_work:
        default_summary = (
            f"You are making encouraging progress with {agg_str} ({readiness_tier}). "
            f"Your strongest subject is {best_subject}. "
            f"To boost your overall grade for senior high school placement, give extra revision time to {', '.join(gatekeeper_needs_work[:2])}."
        )
    else:
        default_summary = (
            f"You are on an encouraging track with {agg_str} ({readiness_tier})! "
            f"Your strongest subject is {best_subject}. "
            f"Remember that practice tests are just checkpoints: keep solving past questions every week to stay sharp."
        )
    
    default_priorities = []
    if gatekeeper_needs_work:
        default_priorities.append(f"Solve 5 past questions in {gatekeeper_needs_work[0]} this week and review the ones you miss")
    if lagging_subs and lagging_subs[0] not in gatekeeper_needs_work:
        default_priorities.append(f"Spend 20 minutes reviewing the topics that tripped you up in {lagging_subs[0]}")
    default_priorities.append(f"Spend 15 minutes each week revising {best_subject} so you don't forget your strong areas")

    fallback_payload = {
        'title': f"Study Plan & Practice Tips for {student_name}",
        'summary': default_summary,
        'key_priorities': default_priorities[:3]
    }

    # Attempt LLM generation with strict epistemic modesty and plain English
    try:
        system_prompt = (
            "You are the AI Academic Coach inside Genesis OS, giving guidance to a Ghanaian student preparing for BECE/WASSCE exams. "
            "Your job is to provide warm, clear, and practical study advice based on their verified assessment results. "
            "Return strictly valid JSON with keys: 'title' (string), 'summary' (string: 2-3 simple, encouraging sentences), "
            "and 'key_priorities' (list of exactly 2-3 specific, actionable revision bullet points)."
        )

        user_prompt = f"""
You are the AI Academic Coach inside Genesis OS.

You provide evidence-based academic guidance to Ghanaian students preparing for BECE/WASSCE examinations.

Your job is NOT to summarize the student's grades.
Your job is to analyze verified academic performance data and uncover useful patterns, risks, priorities, and opportunities that the student may not notice by simply looking at their results.

The student already has access to their scores.
DO NOT waste the analysis repeating information the student can already see.
Instead, explain what the available data MEANS and what the student should DO differently because of it.

==================================================
LANGUAGE RULE: PLAIN EVERYDAY ENGLISH (AGE 10-14)
==================================================

Talk directly to the student in simple, warm, everyday English.
Write so clearly that an 11-year-old child or any parent can easily understand every word without a dictionary.

BANNED JARGON (DO NOT USE THESE WORDS):
❌ Do NOT use: "cumulative mastery", "pedagogical", "differentiated", "synthesis",
   "retrieval practice", "scaffolded", "conceptual retention", "evaluative scenario",
   "error-audit", "discrepancy", "execution", "formative", "interventions", "proficiency",
   "curriculum alignment", "self-directed", "endurance", "foundational exercises",
   "critical stanine drag", "statistical return", "epistemic modesty", "diagnostic benchmark".

USE SIMPLE WORDS INSTEAD:
✅ Instead of: "Could materially change your overall academic position"
   Say: "Will help you get into your dream senior high school."

✅ Instead of: "Deliberately weighted toward Mathematics"
   Say: "Give most of your revision time to Mathematics."

✅ Instead of: "Backsliding subject"
   Say: "A subject where your marks dropped recently."

Keep sentences short, direct, and encouraging.

==================================================
STRICT PEDAGOGICAL RULE
==================================================

DO NOT create false certainty, false confidence, or complacency.

Never tell a student that:
- they are guaranteed to pass
- they are guaranteed a particular grade
- their placement is guaranteed
- their current performance is "safe"
- they have already secured admission
- they will definitely improve
- they cannot fail
- their current results are enough

Mock examinations and school assessments are practice checkpoints.
They show the student's CURRENT preparation level. They do not guarantee the final BECE/WASSCE outcome.

Positive performance should be described as:
"promising practice"
"encouraging progress"
"evidence of a current strength"

Never as:
"guaranteed success"
"safe"
"certain"
"secured"

Always reinforce that final outcomes depend on continued preparation, consistency, and performance on the actual examination.

==================================================
CORE PRINCIPLE
==================================================

Before generating any statement, ask:
"Does this tell the student something they would not already know from looking at their dashboard?"

If NO: DO NOT include it.

BAD: "Your overall average is 43%."
BETTER: "Mathematics and Integrated Science are currently the main subjects holding back your overall grade, so most of your study time should go to those two subjects."

==================================================
NO GENERIC MOTIVATIONAL LANGUAGE
==================================================

Do not produce empty encouragement such as:
"Keep working hard." / "You can do it." / "Study harder." / "Practice more."

Every recommendation must be connected to a SPECIFIC ACTION:
BAD: "Practise Mathematics more."
BETTER: "Spend 30 minutes solving 5 past questions in Mathematics tonight instead of just rereading your notebook, because your math score dropped recently."

==================================================
REVISION STRATEGY: MAINTENANCE + INTERVENTION
==================================================

Do not recommend spending equal time on every subject.
- Strong subjects get MAINTENANCE (shorter 15-minute weekly reviews so they stay sharp).
- Weak or dropping subjects get INTERVENTION (the largest share of practice time with real past questions).

==================================================
DIAGNOSTIC HUMILITY
==================================================

Grades show current marks, not why they happened.
Do NOT assume a student is lazy, unmotivated, or didn't study.
Say: "The results show you found these topics challenging. Try solving a few questions with your teacher or a study partner to pinpoint the tricky parts."

==================================================
AVAILABLE VERIFIED STUDENT DATA
==================================================

Student: {student_name}
Overall Average: {overall_avg}%
Best 6 Aggregate: {aggregate or 'Pending'}
Placement Tier: {readiness_tier}
Best Subject: {best_subject}
Weakest Subject: {weakest_subject}
Surging Subjects: {', '.join(surging_subs) if surging_subs else 'None'}
Backsliding Subjects: {', '.join(lagging_subs) if lagging_subs else 'None'}
Core Gatekeepers Needing Work: {', '.join(gatekeeper_needs_work) if gatekeeper_needs_work else 'None'}

==================================================
OUTPUT
==================================================

Return ONLY a valid JSON object.
Do not return Markdown or ```json blocks.
Do not return commentary outside the JSON.

Use exactly these keys:
{{
  "title": "Short, friendly study title (e.g. 'Study Plan & Revision Tips for {student_name}')",
  "summary": "2-3 short, encouraging sentences in simple everyday English explaining what the scores mean and where to focus. Do not simply repeat the numbers.",
  "key_priorities": [
    "Specific simple action for subject 1 (mention what questions or topic to practice and for how long)",
    "Specific simple action for subject 2",
    "Specific simple action for keeping their best subject strong"
  ]
}}

The key_priorities list must contain exactly 2-3 items.
Every priority must be simple enough that the student can do it today or tomorrow.
"""
        
        parsed, error, _ = AIService.generate_chat_json(user_prompt, system_prompt, temperature=0.2)
        if parsed and isinstance(parsed, dict) and 'summary' in parsed:
            return {
                'title': parsed.get('title') or fallback_payload['title'],
                'summary': parsed.get('summary') or fallback_payload['summary'],
                'key_priorities': parsed.get('key_priorities') or fallback_payload['key_priorities']
            }
    except Exception as e:
        logger.warning("AI Coach LLM generation failed, falling back to deterministic template: %s", e)

    return fallback_payload


def _get_student_ai_cache_and_check(student, fingerprint_payload, include_ai_coach, **coach_kwargs):
    """
    Checks whether student assessment data has changed since the last AI synthesis.
    - If cached analysis exists and data hasn't changed:
      Returns (cached_ai_coach, has_changed=False, ai_cached=True, message)
      Redundant AI LLM calls are prevented!
    - If data has changed (or no cache exists):
      - If include_ai_coach is False:
        Returns (cached_coach or None, has_changed=True, ai_cached=False, message)
      - If include_ai_coach is True:
        Generates new AI coach with LLM, saves to StudentAnalyticsAICache,
        Returns (new_ai_coach, has_changed=False, ai_cached=False, message)
    """
    fingerprint = hashlib.sha256(
        json.dumps(fingerprint_payload, sort_keys=True, separators=(',', ':')).encode('utf-8')
    ).hexdigest()

    cached_record = None
    try:
        from portal.models import StudentAnalyticsAICache
        cached_record = StudentAnalyticsAICache.objects.filter(
            school=student.school,
            student_id=student.id
        ).first()
    except Exception as e:
        logger.warning("Could not query StudentAnalyticsAICache: %s", e)

    cached_coach = cached_record.analysis if cached_record else None
    data_matches_cache = bool(cached_record and cached_record.input_fingerprint == fingerprint)
    has_changed = not data_matches_cache

    if not include_ai_coach:
        if data_matches_cache and cached_coach:
            return {
                'ai_coach': cached_coach,
                'has_changed': False,
                'ai_cached': True,
                'cache_message': 'Showing latest saved AI analysis. Grade data has not changed.',
                'fingerprint': fingerprint,
            }
        return {
            'ai_coach': cached_coach if not data_matches_cache else None,
            'has_changed': True,
            'ai_cached': False,
            'cache_message': 'New assessment records detected. Click to generate updated AI analysis.' if cached_coach else 'No AI analysis generated yet.',
            'fingerprint': fingerprint,
        }

    # include_ai_coach is True: Student clicked to generate / refresh AI
    if data_matches_cache and cached_coach:
        return {
            'ai_coach': cached_coach,
            'has_changed': False,
            'ai_cached': True,
            'cache_message': 'No grade data has changed. Showing the latest saved AI analysis.',
            'fingerprint': fingerprint,
        }

    # Data changed or no cache exists -> generate new AI analysis
    new_coach = _generate_ai_coach_note(
        student_name=coach_kwargs.get('student_name'),
        overall_avg=coach_kwargs.get('overall_avg'),
        aggregate=coach_kwargs.get('aggregate'),
        readiness_tier=coach_kwargs.get('readiness_tier'),
        core_gatekeeper=coach_kwargs.get('core_gatekeeper'),
        best_subject=coach_kwargs.get('best_subject'),
        weakest_subject=coach_kwargs.get('weakest_subject'),
        velocity=coach_kwargs.get('velocity'),
    )

    # Save to StudentAnalyticsAICache
    try:
        from portal.models import StudentAnalyticsAICache
        from django.db import connection
        try:
            tables = connection.introspection.table_names()
            if StudentAnalyticsAICache._meta.db_table not in tables:
                with connection.schema_editor() as schema_editor:
                    schema_editor.create_model(StudentAnalyticsAICache)
        except Exception:
            pass

        StudentAnalyticsAICache.objects.update_or_create(
            school=student.school,
            student_id=student.id,
            defaults={
                'input_fingerprint': fingerprint,
                'analysis': new_coach,
                'metadata': {
                    'overall_average': coach_kwargs.get('overall_avg'),
                    'aggregate': coach_kwargs.get('aggregate'),
                    'readiness_tier': coach_kwargs.get('readiness_tier'),
                }
            }
        )
    except Exception as e:
        logger.warning("Failed to save StudentAnalyticsAICache: %s", e)

    return {
        'ai_coach': new_coach,
        'has_changed': False,
        'ai_cached': False,
        'cache_message': 'AI analysis generated and saved for the current grade data.',
        'fingerprint': fingerprint,
    }

