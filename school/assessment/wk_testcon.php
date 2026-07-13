<?php

include_once("../connections/connection.php");

	$cl = $_POST['class'];
	
	$qu = mysql_query("SELECT deptid from schoolinfo.class WHERE cid = '$cl'");
	$ft = mysql_fetch_array($qu);
	$mycl = $ft['deptid'];

		if($mycl == 10)
		{
			header("location: wk_test.php?class=$cl");
		}
		else if($mycl == 20)
		{
			header("location: wk_testu.php?class=$cl");
		}
		else if($mycl == 30)
		{
			header("location: wk_testj.php?class=$cl");
		}
		else 
		{
			header("location: wk_testK.php?class=$cl");
		}
?>