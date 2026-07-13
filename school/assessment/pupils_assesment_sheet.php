<?php
include_once("../connections/connection.php");

	// get class from assessment form
		$class = $_POST['class'];
		$code = $_POST['code'];
		if($class =='')
		{
			header("Location: assessment_sheet.php"); exit;
		}
$qu_asses =mysql_query("SELECT session, term, year from schoolassess.current_session");
	$row_assess = mysql_fetch_array($qu_asses);
	
	$term = $row_assess['term'];
	$csession = $row_assess['session'];
	$year = $row_assess['year'];
	
	//get subject 
	$qu_subject = mysql_query("SELECT subject_name from schoolinfo.subject WHERE code ='$code'");
	$row_subject = mysql_fetch_array($qu_subject);
	
	// get class
	$quclass = mysql_query("SELECT class from schoolinfo.class WHERE cid ='$class'");
	$row_class = mysql_fetch_array($quclass);
	// get pupils offerng the subject
	$qu_pupils = mysql_query("SELECT t1.studid, t1.code, t3.subject_name, concat(t2.lname, ' ', t2.fname, ' ', IFNULL(t2.mname, ' ') )
	 						as name FROM schoolassess.assessment as t1
							left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
							left JOIN schoolinfo.subject as t3 on t3.code = t1.code
							WHERE t1.session ='$csession' and t1.code ='$code' and t1.cid='$class'
							order by t2.lname, t2.fname");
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
      	ASSESSMENT DATA COLLECTION SHEET FOR <?php 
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
      <p ><?php echo strtoupper($row_subject['subject_name']) ?>  &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp;&nbsp; &nbsp; &nbsp; &nbsp;    <?php  echo $row_class['class']; ?></p>
    </div>
<table width="100%" border="1" style="font-size:12px" cellspacing="0" cellpadding="2">
  <tr style="font-weight:bold; background-color:#333; color:#FFF">
    <td width="5%">No.</td>
    <td width="35%">Name of Pupil</td>
    <td width="7%">EX1</td>
    <td width="7%">EX2</td>
    <td width="6%">EX3</td>
    <td width="5%">EX4</td>
    <td width="5%">HWK1</td>
    <td width="5%">HWK2</td>
    <td width="5%">HWK3</td>
    <td width="5%">HWK4</td>
    <td width="5%">CT1</td>
    <td width="5%">CT2</td>
    <td width="5%">EXAM</td>
  </tr>
  <?php
  	$num = 1;
	while($row_pupil = mysql_fetch_array($qu_pupils))
	{
	
  ?>
  <tr>
    <td><?php  echo $num;?></td>
    <td><?php  echo strtoupper($row_pupil['name']);?></td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <?php
  	$num++;
	}
  ?>
 
</table>
<?php
	
	mysql_close($schoolcon);
	?>	
</body>
</html>