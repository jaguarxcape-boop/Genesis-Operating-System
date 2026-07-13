<?php
	include_once("../connections/connection.php");
	
	$studid = trim($_POST['studid']);
	$class = trim($_POST['classgt1']);
		
	
	//update studnet table
	$stud_unfo = mysql_query("UPDATE schoolinfo.student_tb
							set daystatus = '$class'
							WHERE studid = '$studid'") or die(mysql_error());
	//update accounts
	///$account = mysql_query("UPDATE schoolacc.student_fees_list
		//					set cid = '$class'
			///				WHERE studid = '$studid' and session ='$gt_sess'") or die(mysql_error());
							
	mysql_close($schoolcon);
							
	header("Location: change_status.php?studid=$studid");
	
?>
