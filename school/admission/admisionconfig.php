<?php
	include_once("../connections/connection.php");	
	
	
	function genRegno()
	{
		$year = date('Y');
		$year2 = substr($year,2,2);
		
		$rs ="SELECT max(regno) as id from schoolinfo.student_tb
				WHERE regno like 'JSF/$year2/%'";
		$qu = mysql_query($rs);
		$rw =mysql_fetch_array($qu);
		$regno = substr($rw['id'],7,3);
		
		if($regno =='')
		{
			$id = "JSF/".$year2 . "/001"; 
		}
		else
		{
			$rgno = $regno+1;
			
			if(strlen($rgno) ==1)
			{
				$id = "JSF/".$year2 . "/00".$rgno ;
			}
			else if (strlen($rgno) == 2)
			{
				$id = "JSF/".$year2 . "/0".$rgno ;
			}
			else if (strlen($rgno) == 3)
			{
				$id = "JSF/".$year2 . "/".$rgno ;
			}
		 
		}
		return $id;	
	}
	
	//get current session 
	 //current session
	 $qu_current_session = mysql_query("SELECT * from schoolassess.current_session");
	 $rw_session = mysql_fetch_assoc($qu_current_session);
	 $csession = $rw_session['session'];
	
	// get variables
	$dstatus = $_POST['dstatus'];
	$admission_no  = $_POST['admission'];
	$regno = genRegno();
	$title = $_POST['title'];
	$lname = $_POST['surname'];
	$fname = $_POST['fname'];
	$mname = $_POST['oname'];
	$sex = $_POST['sex'];
	$doa1 = $_POST['doa'];
	$doa = getDate1($doa1);
	$academic_year = $_POST['year'];
	$term = $_POST['term'];
	$level = $_POST['level'];
	$class = trim($_POST['class']);
	$former_school = $_POST['fschool'];
	$dept  = $_POST['department'];
	$ngo = $_POST['ngo'];
	
		preventEmpty($admission_no, $regno, $lname, $fname, $doa, $term, $level, $class);
	// insert into addmission table
		$rsadmin = "insert into schoolinfo.admission
					(admission_no, regno, lname, fname, mname, doa, year, term, former_school,class, session )
					values('$admission_no','$regno','$lname','$fname','$mname','$doa',
					'$academic_year','$term','$former_school', '$class','$csession')";
			$quadmin = mysql_query($rsadmin) or die(mysql_error());
			
	
	
	// insert into student_tb table
	$rsstud = "insert into schoolinfo.student_tb
			(regno, title, lname,mname, fname, doa, sex, entry_class, class, levelid,
			 academic_year, last_school,deptid, ngoid, daystatus)
			values('$regno','$title','$lname','$mname','$fname','$doa','$sex','$class',
			'$class','$level','$academic_year','$former_school','$dept', '$ngo', '$dstatus')";
	$qustud = mysql_query($rsstud);
	
	
	// get account records of student
		
			// get studetn ID
			$qu_stud_id = mysql_query("SELECT studid from schoolinfo.student_tb where regno = '$regno'");
			$rw_stud_id = mysql_fetch_array($qu_stud_id);
			$rs_stud_id = $rw_stud_id['studid'];
			$arrears = 0;
	 //current session
	 $qu_current_session = mysql_query("SELECT * from schoolassess.current_session");
	 $rw_session = mysql_fetch_assoc($qu_current_session);
	 $csession = $rw_session['session'];
	 
	$check_class_fees = mysql_query("SELECT * from schoolacc.term_fees WHERE cid = '$class' and session = '$csession' and st = '$dstatus'");
	///get admission fees 
	$qu_admision = mysql_query("SELECT ad_fee from schoolacc.admission_fee") or die(mysql_error());
				$ft_fee = mysql_fetch_array($qu_admision);
				$ad_fee =  trim($ft_fee['ad_fee']);
				
				if(mysql_num_rows($check_class_fees) ==1)
				{
					
					//selesct fees for the class
					$query_fees_class = mysql_fetch_array($check_class_fees);
	 				
			
					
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
					
				//	echo $ad_fee; exit;
					// insert student fees account details
					$query_account_fees = mysql_query("insert into schoolacc.student_fees_list
						(studid, session, cid, arrears,ad_fee, sch_fees, extra_classes, comp_levy, sports, maintain, pta, oth1, oth2, oth3,
						oth4, oth5, oth6, oth7, oth8, oth9, oth10, oth11, oth12, term_fees, total_amount, amount_left )
						values('$rs_stud_id', '$csession', '$class', '$arrears', '$ad_fee', '$sch_fees', '$extra', '$comp', '$sports', 
						'$maintain', '$pta', '$oth1', '$oth2', '$oth3', '$oth4', '$oth5','$oth6', '$oth7', '$oth8', '$oth9',
						 '$oth10','$oth11','$oth12',
						 sch_fees + extra_classes + comp_levy + sports + maintain + pta + oth1 + oth2 + oth3 +
						oth4 + oth5 + oth6 + oth7 + oth8 + oth9 + oth10 + oth11 + oth12,  ad_fee + term_fees, total_amount)
						") or die(mysql_error());
					
					}
					
				
				else
				{
					 // select fees for the level
					 //selesct fees for the class
				 	$check_class_fees1 = mysql_query("SELECT * from schoolacc.term_fees 
				 								WHERE cid = 0 and  levelid = '$level' and session = '$csession' and st = '$dstatus'");
					$query_fees_class = mysql_fetch_array($check_class_fees1);
					
					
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
					
					//echo $ad_fee; exit;

					// insert student fees account details
					
					$query_account_fees = mysql_query("insert into schoolacc.student_fees_list
						(studid, session, cid, arrears, ad_fee, sch_fees, extra_classes, comp_levy, sports, maintain, pta, oth1, oth2, oth3,
						oth4, oth5, oth6, oth7, oth8, oth9, oth10, oth11, oth12, term_fees, total_amount, amount_left )
						values('$rs_stud_id', '$csession', '$class', '$arrears','$ad_fee', '$sch_fees', '$extra', '$comp', '$sports', 
						'$maintain', '$pta', '$oth1', '$oth2', '$oth3', '$oth4', '$oth5','$oth6', '$oth7', '$oth8', '$oth9',
						 '$oth10','$oth11','$oth12',
						 sch_fees + extra_classes + comp_levy + sports + maintain + pta + oth1 + oth2 + oth3 +
						oth4 + oth5 + oth6 + oth7 + oth8 + oth9 + oth10 + oth11 + oth12,  ad_fee + term_fees, total_amount)
						") or die(mysql_error());
					}
					
				}
				
			
			///// set material record for sudent 
			$listquery = mysql_query("select t1.mid, t1.clid, t2.material, quant, unprice, ttprice from schoolmt.cls_lev_book as t1
										left join schoolmt.materials as t2  on t2.mid = t1.mid
										where session = '$csession' and deptid =  '$dept'
										order by t2.type");
										
			while($rowlist = mysql_fetch_array($listquery))
		{
				$mid = $rowlist['mid'];
				$quant = $rowlist['quant'];
				$unp = $rowlist['unprice'];
				$ttp = $rowlist['ttprice'];
	
	
				///////insert sudent'books
				$quassessment = mysql_query("insert into schoolmt.book_by
											(studid, session, cid, mid, bquant, bamount, btotal)
											values('$rs_stud_id','$csession','$class', '$mid', '$quant', '$unp', '$ttp' )") or die(mysql_error());
				
		}
		 		echo "Student fees set successfully";
		 
	
	
			// all function
			function preventEmpty($add, $reg, $lname, $fname, $doa, $term, $level, $class)
	{
		if(($add =='') || ($reg == '')|| ($lname =='')|| ($fname =='')|| ($doa=='') || ($term =='')|| ($level =='')
		   || ($class =''))
		   {
			   echo "All fields marked * are mandatory; Please make sure you fill them."; exit;
		   }
	}
	
	
	
	function getDate1($date1)
		{
			$day = substr($date1,3,2);
			$mon = substr($date1,0,2);
			$year = substr($date1,6,4);
			
			$date = $year. '-'.$mon. '-'.$day;
			return $date;	
		}
	
	
	//mysql_close($schoolcon);
	
	
	
	
	header("Location : index1.php?level=$level");
	
?>