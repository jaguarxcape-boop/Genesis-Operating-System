<?php
include_once("../connections/connection.php");

	// get class from assessment form
		$class = $_POST['class'];
		
		if($class =='')
		{
			header("Location: ass_summary1.php"); exit;
		}
$qu_asses =mysql_query("SELECT session, term, year from schoolassess.current_session");
	$row_assess = mysql_fetch_array($qu_asses);
	
	//$term = $row_assess['term'];
	//$csession = $row_assess['session'];
	
	$csession = $_POST['sess'];
	$year = $row_assess['year'];
	
	$trm = substr($csession,4,1);
	
	$term = $trm;
	// get all subject in each class
	$query_class_subject = mysql_query("SELECT code from schoolinfo.subject as t1
							left JOIN schoolinfo.class as t2 on t2.deptid = t1.deptid
							where t2.cid = '$class'");
	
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
	$qu_pupils = mysql_query("SELECT t1.studid, t1.code, t3.subject_name, concat(t2.lname, ' ', t2.fname, ' ', IFNULL(t2.mname, ' ') )
	 						as name, t1.pclass, t1.texam, t1.total, t1.grade, t1.position FROM schoolassess.assessment as t1
							left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
							left JOIN schoolinfo.subject as t3 on t3.code = t1.code
							WHERE t1.session ='$csession' and t1.code ='$code' and t1.cid='$class'
							order by t2.lname, t2.fname");
						
						
	// get grade summary of subject
	$qu_grade = mysql_query("SELECT t2.subject_name, t1.grade,count(grade) as gd from schoolassess.assessment as t1
							left JOIN schoolinfo.subject as t2 on t1.code = t2.code
							WHERE t1.session ='$csession' and t1.code ='$code' and t1.cid='$class'
							GROUP BY t1.grade
							ORDER by t1.grade");
							
	$qmin = mysql_query("SELECT MIN(t1.total) AS  mg1 from schoolassess.assessment as t1
						left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
						WHERE t1.cid = '$class' and t1.code = '$code' and t1.session = '$csession' and t1.exam != 0");
	$fmin = mysql_fetch_array($qmin);
	
	$qmax = mysql_query("SELECT MAX(t1.total) AS  mg1 from schoolassess.assessment as t1
						left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
						WHERE t1.cid = '$class' and t1.code = '$code' and t1.session = '$csession' and t1.exam != 0");
	$fmax = mysql_fetch_array($qmax);
	
	$qavg = mysql_query("SELECT ROUND(AVG(t1.total)) AS  avg1 from schoolassess.assessment as t1
						left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
						WHERE t1.cid = '$class' and t1.code = '$code' and t1.session = '$csession' and t1.exam != 0");
	$favg = mysql_fetch_array($qavg);
	
	$qab50 = mysql_query("SELECT count(t1.studid) as num from schoolassess.assessment as t1
						left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
						WHERE t1.cid = '$class' and t1.code = '$code' and t1.session = '$csession' and t1.total > 50");
	$fab50 = mysql_fetch_array($qab50);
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
      	ASSESSMENT SUMMARY <?php 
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

<table width="100%" border="0">
  <tr>
    <td width="84%" rowspan="2">
    <table width="100%" border="1" style="font-size:12px" cellspacing="0" cellpadding="2">
  <tr style="font-weight:bold; background-color:#333; color:#FFF">
    <td width="7%">No.</td>
    <td width="45%">Name of Pupil</td>
    <td width="10%">Class Ex.</td>
    <td width="9%">Exam</td>
      <td width="9%">Total</td>
      <td width="9%">Grade</td>
    <td width="11%">Position</td>
  </tr>
  <?php
  	$num = 1;
	while($row_pupil = mysql_fetch_array($qu_pupils))
	{
	
  ?>
  <tr>
    <td><?php  echo $num;?></td>
    <td><?php  echo strtoupper($row_pupil['name']);?></td>
    <td style="text-align:center"><?php  echo $row_pupil['pclass'];  ?></td>
    <td style="text-align:center"><?php  echo $row_pupil['texam'];  ?></td>
    <td style="text-align:center"><?php  echo $row_pupil['total'];  ?></td>
    <td style="text-align:center"><?php  echo $row_pupil['grade'];  ?></td>
     <td style="text-align:center"><?php  echo $row_pupil['position'];  ?></td>
  </tr>
  <?php
  	$num++;
	}
  ?>

</table>
    </td>
    <td width="16%">
    <table width="100%" border="1" style="font-size:10px" cellspacing="0" cellpadding="8">
    <tr><td colspan="2" style="font-size:12px"> SUMMARY </td> </tr>
  <tr style="font-weight:bold; background-color:#333; color:#FFF">
    <td width="52%">GRADE</td>
    <td width="48%">No. </td>
  </tr>
  <?php
  	$num = 1;
	while($row_grade = mysql_fetch_array($qu_grade))
	{
	
  ?>
  
  <tr>
    <td><?php  echo strtoupper($row_grade['grade']);?></td>
    <td><?php  echo $row_grade['gd'];  ?></td>
  </tr>
  <?php
  	$num++;
	}
  ?>
  <tr>
    <td colspan="2" >
    <?php  
		echo "CLASS MAX MARK : ". $fmax['mg1'];
		echo "<br/>";
		echo "CLASS MIN MARK : ". $fmin['mg1'];
		echo "<br/>";
		echo "CLASS AVG MARK : ". $favg['avg1'];
		echo "<br/>";
		echo "NO. ABOVE 50% : ". $fab50['num'];
		echo "<br/>";
	?>
    </td>
    </tr>
</table>
    </td>
  </tr>
  <tr>
    <td>
    
    
    </td>
  </tr>
</table>
<br style="page-break-after:always" />
<?php
	}
	mysql_close($schoolcon);
	?>	
</body>
</html>