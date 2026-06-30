<!-- #TODO: IMPLEMENT A FEATURE TO BLOCK THE RELEASE OF RESULTS FOR STUDENTS LACKING THE FOLLOWING 
1. REMARKS
2. No attendance
#TODO: THERE SHOULD BE A GLOBAL SETTINGS FOR THE GRADING SCALE THAT WILL BE HANDLED BY THE GENESIS OPERATING SYSTEM TEAM ITSELF AND WILL BE USED ONLY ON THE REPORT CARDS FOR NOW.  SAME APPLIES TO THE GRADING REMARKS ATTACHED TO THE VARIOUS SUBJECTS ON THE REPORT CARDS


#TODO: PROPERLY FIX THE ROLES AND PERMISSION LOGIC. AS IT STANDS THERE ARE NO DASHBOARD FEATURES FOR TEACHERS ASSIGNED SPECIFIC ROLES
#TODO: PROVIE A FEATURE TO QUICKLY ASSIGN PROMOTION DECISIONS TO VARIOUS CLASSES AT A GLANCE 
#TODO: BETTER UNDERSTAND THE PROMOTION DECISION AND LET'S PLAN WAYS TO IMPROVE IT PROACTIVELY


BUGS AFFECTING LOGIC
# TODO: There are no automatic subjects seeding for classes in the EARLY GRADE DEPARTMENT. Only the subjects for the JUNIOR HIGH DEPARTMENT are being seeded. This is a bug that needs to be fixed to ensure that all departments have their subjects properly seeded.
#TODO: Improve the remarks template upload feature to accomodate promotion decisions when it is third term and wire the backend properly to facilitate this improvement. 

BUGS AFFECTING STYLING
 -->



#TODO: Before Closing An Academic Year Perform The Following Checks. 
2. All attendance records have been taken for the active students

#TODO: DUE TO  PROMOTION DECISIONS ADMINS ARE REQUIRED TO INSTANTIATE A NEW ACADEMIC YEAR IN ADVANCE WITH A PREDEFINED START AND END DATE. 
HERE'S THE PROBLEM. AFTER THE CURRENT TERM AND YEAR ENDS AND A SETUP WIZARD APPEARS FOR THEMM TO INSTANTIATE A NEW ACADEMIC YEAR/TERM, WHEN THEY GET TO THE ACADEMIC YEAR/TERM SETTINGS, THEY FIND PROBLEMS OVER THERE. SOME OF THE ERROR MESSAGES THEY RECEIVE WHEN TRYING TO SET THE ACADEMIC YEAR/TERM INCLUDE 

"{starts_at: ["Start date is immutable once the academic year becomes active."],…}
ended_at
: 
["End date is immutable once the academic year becomes active."]
0
: 
"End date is immutable once the academic year becomes active."
starts_at
: 
["Start date is immutable once the academic year becomes active."]
0
: 
"Start date is immutable once the academic year becomes active.""