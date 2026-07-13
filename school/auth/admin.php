<?php
	include_once("../connections/connection.php");
session_start();
	
	$lg_id =   $_SESSION['userid'];
	$lg_name =   $_SESSION['username'];
	if($lg_id=='')
	{
		header("Location: ../../index.php");exit;	
	}
	//get user level
	$qu_teacher = mysql_query("SELECT t1.staffid, roleid from schoolinfo.system_user as t1
							Left JOIN schoolinfo.staff_tb as t2 on t1.staffid = t2.staffid
							WHERE userid = '$lg_id'") or die(mysql_error());
	$teach_id = mysql_fetch_array($qu_teacher);
	$gt_teach_role = $teach_id['roleid'];
	
	
	if($gt_teach_role !=1)
	{
		header("Location: ../setting/logout.php");
		
	}
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>Adminstrator</title>
</head>
<frameset rows="90,*" cols="*" frameborder="no" border="0" framespacing="0">
  <frame src="headerframe.php" name="topFrame" scrolling="No" noresize="noresize" id="topFrame" title="topFrame" />
  <frameset rows="*" cols="165,*" framespacing="0" frameborder="no" border="0">
    <frame src="adminmenu.php" name="adminleft"  noresize="noresize" id="adminleft" title="adminleft" />
    <frame src="bodyframe.php" name="mainFrame" id="mainFrame" title="mainFrame" />
  </frameset>
</frameset>
<noframes><body>
</body></noframes>
</body>
</html>