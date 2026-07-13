<?php
include_once("../connections/connection.php");
	session_start();
	
	 $usid = $_SESSION['userid'];
  	 $name = $_SESSION['username'] ;
		
		// get system date
		
					
	$uid = $usid;
	
	// get form variables
	$csession = $_POST['csess'];
	$studid = $_POST['studid'];
	$amount1 = trim($_POST['pay']);
	
	$fees_id = $_POST['fees_id'];
	
	$amount = $amount1 ;
	
	
	//update student terms fees list
	$query_update =mysql_query("UPDATE schoolacc.student_fees_list
								set arrears = '$amount', amount_left = term_fees + '$amount', total_amount = term_fees + $amount
								WHERE st_fees_id = '$fees_id'");
								

header("Location: set_arrears1.php")	
?>

