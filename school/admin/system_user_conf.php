<?php
	include_once("../connections/connection.php");
	
	$employee = $_POST['emp'];
	$level = $_POST['level'];
	
	$username = $_POST['username'];
	
	
	// prevent duplication of user ids
	$query_check = mysql_query("SELECT * from schoolinfo.system_user
								WHERE userid ='$username'");
		//prevent a teacher with two ids
		$chech_teacher = mysql_query("SELECT * from schoolinfo.system_user
									WHERE staffid = '$employee'");
		if(mysql_num_rows($query_check) ==1)
		{
			echo "User name ". $username. " already exists in the database. "; exit;
		}
		else if (mysql_num_rows($chech_teacher) ==1)
		{
			echo "Employee with id ". $employee . " already has user id created. "; exit;
		}
		else
		{
	$query_insert = mysql_query("insert into schoolinfo.system_user
					(userid, userlevel,password, staffid)
					values('$username','$level',SHA('teacher'),'$employee')") or die(mysql_error());
					
				echo " User created successfully.";
		}
?>