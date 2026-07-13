<?php
	include_once("../connections/connection.php");
// get account records of student
		
			// get studetn ID
			
			$rs_stud_id = $_POST['studid'];
			$arrears = $_POST['arr'];
			
			$qul = mysql_query("SELECT class, levelid from schoolinfo.student_tb WHERE studid = '$rs_stud_id'") or die(mysql_error());
			$fl = mysql_fetch_array($qul);
			$class = $fl['class'];
			$level = $fl['levelid'];
	 //current session
	 $qu_current_session = mysql_query("SELECT * from schoolassess.current_session");
	 $rw_session = mysql_fetch_assoc($qu_current_session);
	 $csession = $rw_session['session'];
	 
	$check_class_fees = mysql_query("SELECT * from schoolacc.term_fees WHERE cid = '$class' and session = '$csession'");
				
				if(mysql_num_rows($check_class_fees) ==1)
				{
					//selesct fees for the class
					$query_fees_class = mysql_fetch_array($check_class_fees);
	 
			$query = mysql_query("SELECT * from schoolacc.student_fees_list WHERE studid = '$rs_stud_id' and session = '$csession'");
					 if(mysql_num_rows($query) ==1)
					 {
					 	echo "Student with id " .$studid . " alread exists <br/>" ;
					
					 }
					else{
					
					//fees variables
					$sch_fees = $query_fees_class['sch_fees'];
					$extra = $query_fees_class['extra_classes'];
					$comp = $query_fees_class['comp_levy'];
					$sports = $query_fees_class['sports'];
					$maintain = $query_fees_class['maintain'];
					$pta = $query_fees_class['pta'];
					$oth1 = $query_fees_class['oth1'];
					$oth2 = $query_fees_class['oth2'];
					$oth3 = $query_fees_class['oth3'];
					$oth4 = $query_fees_class['oth4'];
					$oth5 = $query_fees_class['oth5'];
					$oth6 = $query_fees_class['oth6'];
					$oth7 = $query_fees_class['oth7'];
					$oth8 = $query_fees_class['oth8'];
					$oth9 = $query_fees_class['oth9'];
					$oth10 = $query_fees_class['oth10'];
					$oth11 = $query_fees_class['oth11'];
					$oth12 = $query_fees_class['oth12'];
					
					
					// insert student fees account details
					$query_account_fees = mysql_query("insert into schoolacc.student_fees_list
						(studid, session, cid, arrears, sch_fees, extra_classes, comp_levy, sports, maintain, pta, oth1, oth2, oth3,
						oth4, oth5, oth6, oth7, oth8, oth9, oth10, oth11, oth12, term_fees, total_amount, amount_left )
						values('$rs_stud_id', '$csession', '$class', '$arrears', '$sch_fees', '$extra', '$comp', '$sports', 
						'$maintain', '$pta', '$oth1', '$oth2', '$oth3', '$oth4', '$oth5','$oth6', '$oth7', '$oth8', '$oth9',
						 '$oth10','$pth11','$oth12',
						 sch_fees + extra_classes + comp_levy + sports + maintain + pta + oth1 + oth2 + oth3 +
						oth4 + oth5 + oth6 + oth7 + oth8 + oth9 + oth10 + oth11 + oth12,  arrears + term_fees, total_amount)
						") or die(mysql_error());
					}
					}
					
				
				else
				{
					 // select fees for the level
					 //selesct fees for the class
				 	$check_class_fees1 = mysql_query("SELECT * from schoolacc.term_fees 
				 								WHERE cid = 0 and  levelid = '$level' and session = '$csession'");
					$query_fees_class = mysql_fetch_array($check_class_fees1);
					
					
				$query = mysql_query("SELECT * from schoolacc.student_fees_list WHERE studid = '$rs_stud_id' and session = '$csession'");
					 if(mysql_num_rows($query) ==1)
					 {
					 	echo "Student with id " .$rs_stud_id . " alread exists <br/>" ;
					
					 }
					else{
					//fees variables
					$sch_fees = $query_fees_class['sch_fees'];
					$extra = $query_fees_class['extra_classes'];
					$comp = $query_fees_class['comp_levy'];
					$sports = $query_fees_class['sports'];
					$maintain = $query_fees_class['maintain'];
					$pta = $query_fees_class['pta'];
					$oth1 = $query_fees_class['oth1'];
					$oth2 = $query_fees_class['oth2'];
					$oth3 = $query_fees_class['oth3'];
					$oth4 = $query_fees_class['oth4'];
					$oth5 = $query_fees_class['oth5'];
					$oth6 = $query_fees_class['oth6'];
					$oth7 = $query_fees_class['oth7'];
					$oth8 = $query_fees_class['oth8'];
					$oth9 = $query_fees_class['oth9'];
					$oth10 = $query_fees_class['oth10'];
					$oth11 = $query_fees_class['oth11'];
					$oth12 = $query_fees_class['oth12'];

					
					
					// insert student fees account details
					
					$query_account_fees = mysql_query("insert into schoolacc.student_fees_list
						(studid, session, cid, arrears, sch_fees, extra_classes, comp_levy, sports, maintain, pta, oth1, oth2, oth3,
						oth4, oth5, oth6, oth7, oth8, oth9, oth10, oth11, oth12, term_fees, total_amount, amount_left )
						values('$rs_stud_id', '$csession', '$class', '$arrears', '$sch_fees', '$extra', '$comp', '$sports', 
						'$maintain', '$pta', '$oth1', '$oth2', '$oth3', '$oth4', '$oth5','$oth6', '$oth7', '$oth8', '$oth9',
						 '$oth10','$oth11','$oth12',
						 sch_fees + extra_classes + comp_levy + sports + maintain + pta + oth1 + oth2 + oth3 +
						oth4 + oth5 + oth6 + oth7 + oth8 + oth9 + oth10 + oth11 + oth12,  arrears + term_fees, total_amount)
						") or die(mysql_error());
					}
					
				}
			
		 		echo "Student fees set successfully";
		 
         ?>