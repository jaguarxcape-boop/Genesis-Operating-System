<?php
	include_once("../connections/connection.php");	
	
	$studid = $_POST['studid'];
	$btd = $_POST['bdt'];
	$glan = $_POST['glan'];

	$query = mysql_query("UPDATE schoolinfo.student_tb
							set bdt = '$btd', glan = '$glan'
							WHERE studid = '$studid'") or die(mysql_error());
							
	mysql_close($schoolcon);
	
	header("Location: bece_update1.php");
?>