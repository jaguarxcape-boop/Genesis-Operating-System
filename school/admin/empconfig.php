<?php
	include_once("../connections/connection.php");	
	
	// get variales
	$staffno = $_POST['staffno'];
	$title = strtoupper($_POST['title']);
	$surname = strtoupper($_POST['surname']);
	$fname = strtoupper($_POST['fname']);
	$oname = strtoupper($_POST['oname']);
	$doa1 = $_POST['doa'];
	$doa = getDate1($doa1);
	$dob1 = $_POST['dob'];
	$dob = getDate1($dob1);
	$sex = $_POST['sex'];
	$marital = $_POST['marital'];
	$spouse = $_POST['spouse'];
	$children = $_POST['children'];
	$year = $_POST['year'];
	$term = $_POST['term'];
	$qualification = $_POST['qualifi'];
	$duration = $_POST['duration'];
	$last_school = $_POST['fschool'];
	$mobile = $_POST['mobile'];
	$phone =$_POST['phone'];
	$address = $_POST['address'];
	$email = $_POST['email'];
	$role = trim($_POST['role']);
	
	
	
	
	
	$query = mysql_query("insert into schoolinfo.staff_tb
						(staffno, title, fname, lname, mname, doa, dob, duration, qualification, last_school, 
						marital_status, children, spouse,sex,year,term, mobile, phone, email, address, roleid)
						values('$staffno','$title','$fname','$surname','$oname','$doa','$dob','$duration',
						'$qualification','$last_school','$marital','$children','$spouse','$sex','$year','$term',
						'$mobile','$phone','$email','$address', '$role')") or die(mysql_error());
						
						
	function getDate1($date1)
		{
			$day = substr($date1,3,2);
			$mon = substr($date1,0,2);
			$year = substr($date1,6,4);
			
			$date = $year. '-'.$mon. '-'.$day;
			return $date;
			
		}
						
						
		mysql_close($schoolcon);
		
		header("Location: staffpic.php?stff=$staffno");


?>