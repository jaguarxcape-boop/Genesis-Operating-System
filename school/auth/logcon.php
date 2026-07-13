<?php
session_start();
include_once("../connections/connection.php");

$usid  = $_POST['userid'];

$uspass = $_POST['password'];


		

	$query = mysql_query("SELECT userid, userlevel, password,  concat(lname, ' ', fname,' ',
				IFNULL(mname, ' ')) as fulname, t2.roleid from schoolinfo.system_user as t1
				left JOIN schoolinfo.staff_tb as t2 on t2.staffid = t1.staffid
				WHERE t1.userid = '$usid' AND t1.password = SHA('$uspass') and t2.transfer=0") 
				or die(mysql_error());
				
		
				
if(mysql_num_rows($query) == 1)
{
		$row = mysql_fetch_array($query);	
		$role = trim($row['roleid']);
		$name = $row['fulname'];
		$pass_tk = $row['password'];
	
	$_SESSION['userid'] = $usid;
  	$_SESSION['username']  = $name;
	
		/*$qu_lg = mysql_query("SELECT * from schoollog.logcount WHERE userid = '$name'");
			$ft_lg = mysql_fetch_array($qu_lg);
			$cu_lg = $ft_lg['login'];
			
			
		if(mysql_num_rows($qu_lg) == 1)
		{
			$in_lg = mysql_query("UPDATE schoollog.logcount
								set login = login + 1
								WHERE  userid = '$name'") or die(mysql_error());
		}
		else
		{
				$up_lg = mysql_query("insert into schoollog.logcount
									(userid, login)
									values('$name','1'") or die(mysql_error());
		}*/
	
	
	if($uspass == 'teacher')
	{
		header("location: ../setting/change_pass.php");
	}
	/*elseif(($cu_lg/10) == 1)
	{
		header("location: ../setting/change_pass.php");	
	}*/
	else
	{
	getrole($role);
	}
}

else
{
	header("Location: ../../index.php");exit;
}

function getrole($roleid)
	{
		switch($roleid)
		{
			case 1:
			header("location: admin.php");
			break;
			case 2:
			header("location: indexframe.php");
			break;
			case 3:
			header("location: indexframe.php");
			break;
			case 4:
			header("location: tch.php ");
			break;
			case 5:
			header("location: data.php");
			break;
			case 6:
			header("location: tch.php");
			break;
			case 8:
			header("location: data.php");
			break;
			case 9:
			header("location: accst.php");
			break;
			case 10:
			header("location: store.php");
			break;
	
		}
		
	}
?>