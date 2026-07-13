<?php
	include_once("../connections/connection.php");
	
	$employee = $_POST['staffid'];
	$level = $_POST['level'];
		
		$lv = 0;
		if($level == 5)
		{
			$lv = 2 ;
		}
		else if ($level == 6)
		{
			$lv = 3;
		}
		else
		{
			$lv = 1;
		}
		$query_insert = mysql_query("UPDATE schoolinfo.staff_tb  set roleid =  '$level' 
									WHERE staffid = '$employee'") or die(mysql_error());
		$tq = mysql_query("UPDATE schoolinfo.system_user 	set userlevel =  '$lv'
							WHERE staffid = '$employee'") or die(mysql_error());
					
				echo " Update successful";
?>