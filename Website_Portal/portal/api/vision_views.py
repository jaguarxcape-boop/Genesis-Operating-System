import os
import base64
import json
import requests
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from django.conf import settings

# Initialize Gemini if key exists
GEMINI_API_KEY = os.environ.get('GEMINI_API_KEY')
if GEMINI_API_KEY:
    GEMINI_API_KEY = GEMINI_API_KEY.strip()

class VisionExtractionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if not GEMINI_API_KEY:
            return Response(
                {"error": "Gemini API key is not configured on the server. Please add GEMINI_API_KEY to your .env file."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE
            )

        context_type = request.data.get('context_type', 'attendance')
        image_base64 = request.data.get('image')
        metadata = request.data.get('expected_students', [])
        criteria = request.data.get('criteria', {})

        if not image_base64:
            return Response({"error": "No image provided"}, status=status.HTTP_400_BAD_REQUEST)

        try:
            if ',' in image_base64:
                image_base64 = image_base64.split(',')[1]
            
            # Test decoding to ensure it's valid
            base64.b64decode(image_base64)
        except Exception:
            return Response({"error": "Invalid base64 image encoding"}, status=status.HTTP_400_BAD_REQUEST)

        # Create the prompt based on context
        prompt = ""
        if context_type == 'attendance':
            prompt = """
You are an expert AI data extraction assistant. I have provided an image of a student attendance sheet.
First, verify that the image is actually an attendance sheet (look for Present/Absent/Late markers, ticks, or attendance-related headers).
If it is a grading sheet or completely unrelated, flag it as invalid.

I am also providing a list of expected students in this class.
Your task is to identify the students and their attendance status (Present, Absent, or Late) from the image.
If there are remarks written next to a student, extract those too.
Map the extracted data to the provided student list.

Expected Students List (JSON format):
{student_list}

Return the data STRICTLY as a JSON object with the following structure exactly:
{
  "is_valid_context": true or false,
  "feedback_message": "A helpful message explaining why it failed validation (e.g. 'This looks like a grading sheet, not attendance.'), or an empty string if valid.",
  "extracted_data": [
    {
      "student_id": 123,
      "status": "PRESENT" | "ABSENT" | "LATE",
      "remark": "any handwritten note, or empty string"
    }
  ]
}

If a student from the list is not found on the sheet or has no mark, do not include them in the extracted_data array.
"""
        elif context_type == 'grades':
            labels = criteria.get('labels', {
                'test_1': 'Test 1',
                'group_work': 'Group Work',
                'test_2': 'Test 2',
                'project_work': 'Project Work',
                'exam_score': 'Exam'
            })
            
            # Dynamically build the JSON schema block for grades
            schema_fields = ',\n      '.join([f'"{key}": 85.5' for key in labels.keys()])
            schema_description = '\\n'.join([f'- {key}: {label}' for key, label in labels.items()])

            prompt = f"""
You are an expert AI data extraction assistant. I have provided an image of a student grading sheet.
First, verify that the image is actually a grading sheet (look for numeric scores, test marks, exam columns).
If it is an attendance register with only checkmarks or P/A, flag it as invalid.

I am also providing a list of expected students in this class.
Your task is to extract the numeric score/grade for each student for the following assessment columns:
{schema_description}

Map the extracted data to the provided student list.

Expected Students List (JSON format):
{{student_list}}

Return the data STRICTLY as a JSON object with the following structure exactly:
{{
  "is_valid_context": true or false,
  "feedback_message": "A helpful message explaining why it failed validation (e.g. 'This looks like an attendance sheet, not grades.'), or an empty string if valid.",
  "extracted_data": [
    {{
      "student_id": 123,
      {schema_fields}
    }}
  ]
}}

If a student from the list is not found on the sheet or has no mark, do not include them in the extracted_data array.
If a student is found but a specific column has no mark, you may omit that specific column's key or set it to null.
"""
        elif context_type == 'remarks':
            prompt = """
You are an expert AI data extraction assistant. I have provided an image of a student remarks sheet.
First, verify that the image actually contains written remarks or comments.
If it only contains numeric grades or attendance ticks, flag it as invalid.

I am also providing a list of expected students in this class.
Your task is to extract the handwritten or printed remarks/comments for each student from the image.
Map the extracted data to the provided student list.

Expected Students List (JSON format):
{student_list}

Return the data STRICTLY as a JSON object with the following structure exactly:
{
  "is_valid_context": true or false,
  "feedback_message": "A helpful message explaining why it failed validation, or an empty string if valid.",
  "extracted_data": [
    {
      "student_id": 123,
      "remark": "Excellent work this term."
    }
  ]
}

If a student from the list is not found on the sheet or has no remark, do not include them in the extracted_data array.
"""
        else:
            return Response({"error": f"Unknown context type: {context_type}"}, status=status.HTTP_400_BAD_REQUEST)

        # Inject metadata
        prompt = prompt.replace("{student_list}", json.dumps(metadata))

        try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent?key={GEMINI_API_KEY}"
            headers = {'Content-Type': 'application/json'}
            payload = {
                "contents": [{
                    "parts": [
                        {"text": prompt},
                        {
                            "inline_data": {
                                "mime_type": "image/jpeg",
                                "data": image_base64
                            }
                        }
                    ]
                }],
                "generationConfig": {
                    "responseMimeType": "application/json"
                }
            }

            response = requests.post(url, headers=headers, json=payload)
            response.raise_for_status()
            result_json = response.json()
            
            raw_text = result_json['candidates'][0]['content']['parts'][0]['text'].strip()
            
            # Use regex to extract JSON just in case the model wraps it despite the mime type
            import re
            json_match = re.search(r'\[.*\]|\{.*\}', raw_text, re.DOTALL)
            if json_match:
                raw_text = json_match.group(0)
            
            parsed_data = json.loads(raw_text)
            
            is_valid = parsed_data.get('is_valid_context', True)
            if not is_valid:
                error_msg = parsed_data.get('feedback_message', 'The uploaded image does not match the expected context.')
                return Response({"error": error_msg}, status=status.HTTP_400_BAD_REQUEST)
                
            return Response({"success": True, "data": parsed_data.get('extracted_data', [])})

        except requests.exceptions.RequestException as e:
            return Response({"error": f"API Request Failed: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
        except json.JSONDecodeError:
            return Response({"error": "Failed to parse AI output into JSON", "raw_output": raw_text}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
