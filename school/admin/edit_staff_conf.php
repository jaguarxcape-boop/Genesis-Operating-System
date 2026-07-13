<?php
	include_once("../connections/connection.php");	
	
	// get variales
	$staffid = $_POST['staff'];
	$staffno = $_POST['staffno'];
	$title = strtoupper($_POST['title']);
	$surname = strtoupper($_POST['surname']);
	$fname = strtoupper($_POST['fname']);
	$oname = strtoupper($_POST['oname']);
	//$doa1 = $_POST['doa'];
	//$doa = getDate1($doa1);
	$dob1 = $_POST['dob'];
	$dob = getDate1($dob1);
	$fap1 = $_POST['fap'];
	$fap = getDate1($fap1);
	$dap1 = $_POST['dap'];
	$dap = getDate1($dap1);
	$lap1 = $_POST['lap'];
	$lap = getDate1($lap1);
	$marital = $_POST['marital'];
	$children = $_POST['children'];
	$qualification = $_POST['qualifi'];
	$duration = $_POST['duration'];
	$mobile = $_POST['mobile'];
	$phone =$_POST['phone'];
	$address = $_POST['address'];
	$email = $_POST['email'];
	$regid = $_POST['regid'];
	$snnit = $_POST['snnit'];
	$rank = $_POST['rank'];
	$role = $_POST['role'];
	$pbirth = $_POST['pbirth'];
	$nation = $_POST['nation'];
	$idtype = $_POST['idtype'];
	$idnum = $_POST['idnum'];
	$poti = $_POST['poti'];
	$salary = $_POST['salary'];
	$hus = $_POST['hus'];
	$location = $_POST['location'];
	
	$query = mysql_query("UPDATE schoolinfo.staff_tb
						SET  title = '$title', fname = '$fname', lname = '$surname', mname = '$oname',  dob = '$dob',
						duration = '$duration', qualification = '$qualification', marital_status = '$marital', children = '$children',
						mobile = '$mobile', phone = '$phone', email = '$email', address = '$address', gesid = '$staffno',
						regid ='$regid', snnit = '$snnit', rankid = '$rank', roleid = '$role', type = '$idtype', nationid = '$nation',
						idno = '$idnum', salary = '$salary', fdate = '$fap', dpost = '$dap', lpromo = '$lap', hus = '$hus', 
						location = '$location', pbirth = '$pbirth', poti = '$poti' 
						where staffid = '$staffid'") or die(mysql_error());
						
						
	function getDate1($date1)
		{
			$day = substr($date1,3,2);
			$mon = substr($date1,0,2);
			$year = substr($date1,6,4);
			
			$date = $year. '-'.$mon. '-'.$day;
			return $date;
			
		}
					
		mysql_close($schoolcon);
		
	//header("Location: edit_staff1.php");


?>