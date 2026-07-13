<?php
include_once("../connections/connection.php");	
	$class = $_POST['class'];
	$studid = $_POST['studid'];
	$session = $_POST['sess'];
	
	$ctstud = count($studid);
	echo $ctstud; 
		for($a = 0; $a < $ctstud; $a++)
		{
			$instud = $studid[$a];
				
	$quassessment = mysql_query("UPDATE schoolinfo.student_tb
								set completed = 1 WHERE studid = '$instud'") or die(mysql_error());
		}
	

	echo "Students completion added successfully";
	
	

?><?php
	
	mysql_close($schoolcon);
	?>	