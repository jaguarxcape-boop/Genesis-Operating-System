<?php
	include_once("../connections/connection.php");
	
	$studid = trim($_POST['studid']);
	$class = trim($_POST['classgt1']);
		
	
		
	
	//update studnet table
	$stud_unfo = mysql_query("UPDATE schoolinfo.student_tb
							set cfid = '$class'
							WHERE studid = '$studid'") or die(mysql_error());
	
	mysql_close($schoolcon);
							
	header("Location: change_class_d.php?studid=$studid");
	
?>
