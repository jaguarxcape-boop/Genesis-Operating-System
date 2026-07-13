<?php
	include_once("../connections/connection.php");	
	session_start();
	
	$lg_id =   $_SESSION['userid'];
	$lg_name =   $_SESSION['username'];
	if($lg_id=='')
	{
		header("Location: ../../index.php");exit;	
	}
	// get system variables
	$pass1 = $_POST['pass1'];
	$pass2 = $_POST['pass2'];
	
	if($pass1 == $pass2)
	{
		$query = mysql_query("UPDATE schoolinfo.system_user
							set password = SHA('$pass1')
							WHERE userid = '$lg_id'")  or die(mysql_error());
		header("Location: logout.php");
	}
	else
	{
		echo "Please make sure the two passwords are the same"; exit;
	}
	
	
?>