<?php
include_once("../connections/connection.php");

//get form variables

$sub_session = $_GET['csess'];
$sub_stud = $_GET['studid'];


	//echo $sub_session . " ". $sub_stud; exit;
	$query = mysql_query("DELETE from schoolassess.assessment
						WHERE  studid = '$sub_stud' and session = '$sub_session' ") or die(mysql_error()); 
						
	mysql_close($schoolcon);
	
	//redirect to main form
	 header("Location: delete_subject.php")


?>