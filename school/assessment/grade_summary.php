<?php
include_once("../connections/connection.php");

	// get class from assessment form
		$class = $_POST['class'];
		$csession = $_POST['sess'];
		
		if($class =='')
		{
			header("Location: index.php"); exit;
		}
$qu_asses =mysql_query("SELECT session, term, year from schoolassess.current_session");
	$row_assess = mysql_fetch_array($qu_asses);
	$term = substr($csession,4,1);
	//$term = $row_assess['term'];
	// = $row_assess['session'];
	$year = $row_assess['year'];
	
	// get all subject in each class
	$query_class_subject = mysql_query("SELECT code from schoolinfo.subject as t1
							left JOIN schoolinfo.class as t2 on t2.levelid = t1.levelid
							where t2.cid = '$class'");
	
	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>score sheet</title>
</head>

<body>
<div align="center" style="font-size:14px; font-weight:bold">
      <p>JASIKAN ST. FRANCIS' COMPLEX SCHOOL </p>
      <p>
      	GRADE SUMMARY <?php 
			if($term ==1)
			{
				echo " FIRST TERM ";
			}
			else if ($term == 2)
			{
				echo " SECOND TERM ";
			}
			else if ($term ==3)
			{
				echo " THIRD TERM ";
			}
		echo " ".$year. " ACADEMIC YEAR"; ?>
      </p>
      
      <?php
	  while($row_class_subject = mysql_fetch_array($query_class_subject))
	{
		$code = $row_class_subject['code'];
	//get subject 
	$qu_subject = mysql_query("SELECT subject_name from schoolinfo.subject WHERE code ='$code'");
	$row_subject = mysql_fetch_array($qu_subject);
	
	// get class
	$quclass = mysql_query("SELECT class from schoolinfo.class WHERE cid ='$class'");
	$row_class = mysql_fetch_array($quclass);
	// get pupils offerng the subject
	$qu_pupils = mysql_query("SELECT t2.subject_name, t1.grade,count(grade) as gd from schoolassess.assessment as t1
							left JOIN schoolinfo.subject as t2 on t1.code = t2.code
							WHERE t1.session ='$csession' and t1.code ='$code' and t1.cid='$class'
							GROUP BY t1.grade
							ORDER by t1.grade");
	  ?>
      <p ><?php echo strtoupper($row_subject['subject_name']) ?>  &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp;&nbsp; &nbsp; &nbsp; &nbsp;    <?php  echo $row_class['class']; ?></p>
    </div>
<table width="100%" border="1" style="font-size:11px" cellspacing="0" cellpadding="0">
  <tr style="font-weight:bold; background-color:#333; color:#FFF">
    <td width="52%">GRADE</td>
    <td width="48%">NUMBER OF PUPILS </td>
  </tr>
  <?php
  	$num = 1;
	while($row_pupil = mysql_fetch_array($qu_pupils))
	{
	
  ?>
  <tr>
    <td align="center" valign="middle"><?php  echo strtoupper($row_pupil['grade']);?></td>
    <td align="center" valign="middle"><?php  echo $row_pupil['gd'];  ?></td>
  </tr>
  <?php
  	$num++;
	}
  ?>
</table>
<?php
	}
	mysql_close($schoolcon);
	?>	
</body>
</html>