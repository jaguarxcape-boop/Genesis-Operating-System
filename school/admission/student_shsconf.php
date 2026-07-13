<?php
	include_once("../connections/connection.php");	
	
	$studid = $_POST['studid'];
	$shs = $_POST['shs'];
	$prog = $_POST['prog'];
	$yr = $_POST['yr'];
	
	$qu_dup = mysql_query("SELECT * from schoolinfo.senior_high
							WHERE studid = '$studid'") or die(mysql_error());
							
	if(mysql_num_rows($qu_dup) == 1)
	{
	}
	else
	{
		$insert = mysql_query("insert into schoolinfo.senior_high
							(year, studid, schid, progid)
							values('$yr','$studid','$shs','$prog')") or die(mysql_error());
	}
	
	header("Location : student_shs1.php");
	
?>