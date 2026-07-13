<?php
	include_once("../connections/connection.php");	
	
	if(isset($_POST['send']))
	{
		// get form variables
	$regnob = $_POST['regno'];
	$level = $_POST['level'];
	$studid = $_POST['studid'];
	$title = strtoupper($_POST['title']);
	$sname = strtoupper($_POST['surname']);
	$fname = strtoupper($_POST['fname']);
	$mname = strtoupper($_POST['oname']);
	$dob1 = $_POST['dob'];
	$dob = getDate1($dob1);
	$sex = $_POST['sex'];
	$doa1 = $_POST['doa'];
	$doa = getDate1($doa1);
	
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
	$ngo = $_POST['ngo'];
	
	
	/// update records
	$query = mysql_query("UPDATE schoolinfo.student_tb
						set title ='$title', lname ='$sname', mname ='$mname', fname = '$fname', doa = '$doa', dob ='$dob', 
						sex = '$sex', class ='$class', guardian_name ='$gurdian', guardian_address = '$adress', 
						phone ='$phone', mobile ='$mobile', last_school ='$formanerSchool',
						home_town ='$hometown', regionid ='$region', email ='$mail',
						nationid ='$nation', houseid ='$house',roomno ='$room', daystatus ='$day', religion ='$religion',
						residence ='$residence', houseno = '$hsno', live_with ='$lives', occupation ='$occupation',
						 education ='$education',father = '$father', mother ='$mother', ngoid = '$ngo'
						where studid = '$studid'") or die(mysql_error());
						
			
		header("Location: addpics.php?regno=$regnob&level=$level");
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
	
	
?>