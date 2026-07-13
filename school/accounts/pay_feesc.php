<?php
session_start();
include_once("../connections/connection.php");
$usid = $_SESSION['userid'];
  	 $name = $_SESSION['username'] ;
	 $idd = mysql_query("SELECT t1.roleid from schoolinfo.staff_tb t1
			left JOIN schoolinfo.system_user as t2 on t1.staffid = t2.staffid
			where t2.userid = '$usid'");
	$gt_idd = mysql_fetch_assoc($idd);
	
		
	if($gt_idd['roleid'] == 1)
{
	header("location: pay_fees1.php");
}
else
{
	header("location: pay_fees1.php");
}


?>