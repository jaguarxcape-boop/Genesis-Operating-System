<?php
include_once("../connections/connection.php");

$instud = $_GET['regno'];
$insub = $_GET['code'];
$csession = $_GET['csess'];
$class = $_GET['cl'];
 
  $check = mysql_query("SELECT * from schoolassess.assessment
		WHERE studid = '$instud' and session = '$csession' and code = '$insub' and cid = '$class'");
		
	if(mysql_num_rows($check) >= 1)
	{
		
	}
	else{
$quassessment = mysql_query("insert into schoolassess.assessment
								(studid, session, code,cid)
								values('$instud','$csession','$insub','$class')") or die(mysql_error());
	}
								
	mysql_close($schoolcon);	
	
	header("Location: special_subject.php?regno=$instud");						
?>