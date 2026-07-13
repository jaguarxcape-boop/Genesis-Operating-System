<?php
	include_once("../connections/connection.php");
session_start();
	
	$lg_id =   $_SESSION['userid'];
	$lg_name =   $_SESSION['username'];
	if($lg_id=='')
	{
		header("Location: ../../index.php");exit;	
	}
	
	
	//get current session
	$qu_ses = mysql_query("SELECT session from schoolassess.current_session") or die(mysql_error());
	$sess = mysql_fetch_array($qu_ses);
	$gt_sess = $sess['session'];	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>techer</title>

<style type="text/css" >
html
{ 	
	font-family: Arial, Helvetica, sans-serif; 
	font-size:12px; 
	background-color:#CCF;
}

.me td{ padding:2%; font-size:12px; font-weight:bold; color: #FFF; background-color:#7F7FFF;}
a:hover{color:#C90;}
</style>
</head>

<body style="font-size:12px;; color:#C3C">
<table border="0" cellspacing="4">
<tr class="me"><td width="126"> Assessment </td></tr>
<tr> <td>
<a href="../assessment/subject_marks2.php" target="mainFrame"> Student Marks</a>
</td></tr>
<tr> <td>
<a href="../assessment/ind_subject1.php" target="mainFrame"> Individual Marks</a>
</td></tr>
<tr> <td>
<a href="../assessment/teacher_promotion.php" target="mainFrame">  Teacher's Remarks</a>
</td></tr>
<tr> <td>
<a  target="mainFrame" href="../assessment/teacher_report_sheet.php"> Report Sheet</a>
</td></tr>
<tr> <td>
<a href="../assessment/tch_ass_summary1.php" target="mainFrame"> Assessment Sheet</a>
</td></tr>
<tr> <td>
<a href="../assessment/tch_sba1.php" target="mainFrame"> Subject SBA</a>
</td></tr>
<tr> <td>
<a href="../teacher/monthassessment1.php" target="mainFrame"> Class Exercise</a>
</td></tr>
<tr> <td>
<a href="../assessment/mock_tch1.php" target="mainFrame"> Enter Mock Marks</a>
</td></tr>
<tr><td>
<a href="../setting/change_pass.php" target="_parent" >Change Password</a> 
</td></tr>
<tr><td>
<a href="../admission/addclass_picture1.php"  target="mainFrame"> Add Picture</a>
</td></tr>
<?php
$classquery= mysql_query("SELECT t1.cid, t1.staffid, t2.class from schoolinfo.teacher_class as t1
							left join schoolinfo.system_user as t3 on t3.staffid = t1.staffid
							left join schoolinfo.class as t2 on t2.cid = t1.cid
							WHERE  userid = '$lg_id' and t1.session = '$gt_sess'") or die(mysql_error());
												
					$classrow = mysql_fetch_array($classquery);
					
					if($classrow['cid'] == 15 || $classrow['cid'] == 8)
					{
						
?>
<tr> <td>
<a href="../assessment/dev_score_sh1.php" target="mainFrame"> Enter Progress</a>
</td></tr>

<tr> <td>
<a href="../assessment/dev_promo1.php" target="mainFrame"> Progress Promotion </a>
</td></tr>

<?php
					}
					
		$classquery= mysql_query("SELECT  t1.staffid, t3.gender from schoolinfo.system_user as t1
									left join schoolinfo.house_master as t3 on t3.staffid = t1.staffid
									WHERE t1.userid = '$lg_id'") or die(mysql_error());
												
					$classrow = mysql_fetch_array($classquery);
					
					if($classrow['gender'] == 'M' || $classrow['gender'] == 'F')
					{			
?>
<tr> <td>
<a href="../assessment/tch_boarder1.php" target="mainFrame"> Boarders Remarks</a>
</td></tr>
<tr><td>
<a href="../admin/boarder22_1.php" target="mainFrame" > Boarders List</a> 
</td></tr>


<?php
					}
?>
<tr> <td>
<p></p>
<p></p>
<a href="../setting/logout.php" target="_parent" >Sign Out </a>
</td></tr>
</table>

</body>
</html>