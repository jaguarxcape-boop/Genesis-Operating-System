<?php
include_once("../connections/connection.php");

//get form variables
$sub_code = $_GET['code'];
$sub_session = $_GET['csess'];
$sub_stud = $_GET['studid'];

	$query = mysql_query("DELETE from schoolassess.assessment
						WHERE code = '$sub_code' and session = '$sub_session' and studid = '$sub_stud'") or die(mysql_error()); 
						
	mysql_close($schoolcon);
	
	//redirect to main form
	 header("Location: delete_subject.php")


?>