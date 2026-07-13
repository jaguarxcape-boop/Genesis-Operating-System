<?php
	include_once("../connections/connection.php");	
	
	if(isset($_POST['send']))
	{
		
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
	// get form variables
	$regnob = genRegno();
	$title = strtoupper($_POST['title']);
	$sname = strtoupper($_POST['surname']);
	$fname = strtoupper($_POST['fname']);
	$mname = strtoupper($_POST['oname']);
	$dob1 = $_POST['dob'];
	$dob = getDate1($dob1);
	$sex = $_POST['sex'];
	$doa1 = $_POST['doa'];
	$doa = getDate1($doa1);
	$academic_year = $_POST['year'];
	$term = $_POST['term'];
	$level = $_POST['level'];
	$class = $_POST['class'];
	$formanerSchool = $_POST['fschool'];
	$gurdian = ucfirst($_POST['guardian']);
	$adress = $_POST['address'];
	$phone = $_POST['phone'];
	$mobile = $_POST['mobile'];
	$hometown = ucfirst($_POST['town']);
	$region = $_POST['region'];
	$nation = $_POST['nation'];
	$mail = $_POST['mail'];
	$day = $_POST['day'];
	$house = $_POST['house'];
	$room = $_POST['room'];
	$dept = $_POST['department'];
	$religion = $_POST['religion'];
	$lives  =$_POST['lives'];
	$residence = $_POST['residence'];
	$hsno = $_POST['hsno'];
	$occupation = $_POST['occupation'];
	$education = $_POST['educa'];
	$father = $_POST['father'];
	$mother = $_POST['mother'];
	
		Preventempty($regnob, $sname, $fname, $academic_year, $term, $level, $class);
		
	$result = "insert into schoolinfo.student_tb
			(regno, title, lname, mname, fname, doa, dob, sex, class, levelid, academic_year,
			guardian_name, guardian_address, phone, mobile, last_school, home_town, regionid, email,
			 nationid, houseid,roomno, daystatus,deptid, religion, residence, houseno, live_with, occupation, education,
			 father, mother)
			values('$regnob','$title','$sname','$mname','$fname','$doa','$dob','$sex',
			'$class','$level','$academic_year','$gurdian','$adress','$phone',
			'$mobile','$formanerSchool','$hometown','$region','$mail','$nation','$house','$room',
			'$day','$dept', '$religion','$residence','$hsno','$lives','$occupation','$education', '$father','$mother')" ;
	$query= mysql_query($result) or die(mysql_error());
	}
	
	function Preventempty($rgno, $lnm, $fnm, $year, $trm, $level, $class)
	{
		if ( $lnm =='' || $fnm ==''|| $year == '' || $trm =='' 
		||  $level=='' || $class =='')
		{
			header("Location: studentdetails.php");exit;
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
	mysql_close($schoolcon);
	
	header("Location: addpics.php?regno=$regnob&level=$level");
?>

