<?php
	include_once("../connections/connection.php");
	
	$studid = trim($_POST['studid']);
	$class = trim($_POST['classgt1']);
		
	
	//get current session 
	$qu_ses = mysql_query("SELECT session from schoolassess.current_session");
	$sess = mysql_fetch_array($qu_ses);
	$gt_sess = $sess['session'];
	
	//get levelid
	$level_query = mysql_query("SELECT levelid from schoolinfo.class where cid = '$class'");
	$fetch_level = mysql_fetch_array($level_query);
	$level = trim($fetch_level['levelid']);
		
	
	//update assessment
	$result = mysql_query("UPDATE schoolassess.assessment
							set cid = '$class'
							WHERE session = '$gt_sess' and studid = '$studid'") or die(mysql_error());
	//update studnet table
	$stud_unfo = mysql_query("UPDATE schoolinfo.student_tb
							set class = '$class', levelid = '$level'
							WHERE studid = '$studid'") or die(mysql_error());
	//update accounts
	$account = mysql_query("UPDATE schoolacc.student_fees_list
							set cid = '$class'
							WHERE studid = '$studid' and session ='$gt_sess'") or die(mysql_error());
							
	mysql_close($schoolcon);
							
	header("Location: change_class_d.php?studid=$studid");
	
?>
