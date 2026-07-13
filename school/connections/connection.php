<?php

// connect to database
	$hostname_school = "localhost";
	$username_school = "root";
	$password_school = "";
	$database_name = "schoolinfo";
$schoolcon = mysql_pconnect($hostname_school, $username_school, $password_school) or trigger_error(mysql_error(),E_USER_ERROR);

	
?>