<?php
	include_once("../connections/connection.php");
session_start();
	
	$lg_id =   $_SESSION['userid'];
	$lg_name =   $_SESSION['username'];
	if($lg_id=='')
	{
		header("Location: ../../index.php");exit;	
	}
?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>ST. FRANCIS' DATA CLERK'S PORTAL</title>
</head>
<frameset rows="90,*" cols="*" frameborder="no" border="0" framespacing="0">
  <frame src="headerframe.php" name="topFrame" scrolling="No" noresize="noresize" id="topFrame" title="topFrame" />
  <frameset rows="*" cols="140,*" framespacing="0" frameborder="no" border="0">
    <frame src="accstaffmenu.php" name="accstaffmenu"  noresize="noresize" id="leftFrame" title="leftFrame" />
    <frame src="bodyframe.php" name="mainFrame" id="mainFrame" title="mainFrame" />
  </frameset>
</frameset>
<noframes><body>
</body></noframes>
</body>
</html>