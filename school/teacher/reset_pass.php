<?php
	include_once("../connections/connection.php");
	
	$employee = $_GET['staffid'];
		
	
	
	$query_insert = mysql_query("UPDATE schoolinfo.system_user
								set password = SHA1('teacher')
								WHERE staffid = '$employee'") or die(mysql_error());
					
				echo " Edit successful";
	
?>