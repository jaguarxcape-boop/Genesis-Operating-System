<?php
include_once("../connections/connection.php");

	// get class from assessment form
		$class = $_POST['class'];
			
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
	
						
						

							
		//get school data
	$sch_query = mysql_query("SELECT school_name, address from schoolinfo.school_data") or die(mysql_error());
	$sch_fetch = mysql_fetch_array($sch_query);
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>score sheet</title>
</head>

<body>
<div align="center" style="font-size:14px; font-weight:bold">
      <p><?php echo $sch_fetch['school_name'];  ?></p>
      <p>
      	MOCK SUMMARY <?php 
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
      <p ><?php echo strtoupper($row_subject['subject_name']) ?> &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp;&nbsp; &nbsp; &nbsp; &nbsp;    <?php  echo $row_class['class']; ?></p>
    </div>

<table width="100%" border="0">
  <tr>
    <td width="84%" rowspan="2">
    <table width="100%" border="1" style="font-size:12px" cellspacing="0" cellpadding="2">
  <tr style="font-weight:bold; background-color:#333; color:#FFF">
    <td width="5%">No.</td>
    <td width="32%">Name of Pupil</td>
    <td width="7%">MK1</td>
    <td width="7%">Grade</td>
    <td width="7%">MK2</td>
    <td width="6%">Grade</td>
    <td width="6%">MK3</td>
    <td width="6%">Grade</td>
    <td width="6%">MK4</td>
    <td width="6%">Grade</td>
    <td width="6%">MK5</td>
    <td width="6%">Grade</td>
    <td width="6%">MK6</td>
    <td width="6%">Grade</td>
      <td width="6%">MK7</td>
      <td width="6%">Grade</td>
      <td width="6%">TOTAL</td>
    <td width="13%">100%</td>
  </tr>
  <?php
  	
	for($i =1; $i <= 2; $i++)
	{
			if($i ==1)
			{
				$sx = 'M'; $gender = "BOYS";
				
				
			}
			else
			{
				$sx = 'F'; $gender = "GIRLS";
				
			}
     
	 // get pupils offerng the subject
	$qu_pupils = mysql_query("SELECT t1.studid, t1.code, t3.subject_name, concat(t2.lname, ' ', t2.fname, ' ', IFNULL(t2.mname, ' ') )
	 						as name, mk1, grd1, pst1, mk2, grd2, pst2, mk3, grd3, pst3, mk4, grd4, pst4,
							mk5, grd5, pst5, mk6, grd6, pst6, mk7, grd7, pst7 FROM schoolassess.mork as t1
							left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
							left JOIN schoolinfo.subject as t3 on t3.code = t1.code
							WHERE t1.session ='$csession' and t1.code ='$code' and t1.cid='$class'and t2.sex = '$sx'
							order by t2.lname, t2.fname") or die(mysql_error());
							
	
		?>
  <tr style="font-weight:bold; ">
    <td colspan="2" align="center"  style="font-size:12px; font-weight:bold"><?php   echo $gender; ?></td>
    <td align="center"  style="font-size:12px; font-weight:bold">&nbsp;</td>
    <td align="center"  style="font-size:12px; font-weight:bold">&nbsp;</td>
    <td align="center"  style="font-size:12px; font-weight:bold">&nbsp;</td>
    <td width="6%">&nbsp;</td>
    <td width="6%">&nbsp;</td>
    <td width="6%">&nbsp;</td>
    <td width="6%">&nbsp;</td>
    <td width="6%">&nbsp;</td>
    <td width="6%">&nbsp;</td>
    <td width="6%">&nbsp;</td>
    <td width="6%">&nbsp;</td>
    <td width="6%">&nbsp;</td>
    <td width="6%">&nbsp;</td>
    <td width="6%">&nbsp;</td>
    <td width="6%">&nbsp;</td>
     <td width="13%">&nbsp;</td>
  <?php
  	$num = 1;
	while($row_pupil = mysql_fetch_array($qu_pupils))
	{
	
  ?>
  <tr>
    <td><?php  echo $num;?></td>
    <td><?php  echo strtoupper($row_pupil['name']);?></td>
    <td style="text-align:center"><?php  $m1= $row_pupil['mk1']; echo $m1; ?></td>
    <td style="text-align:center"><?php  echo $row_pupil['grd1']; ?></td>
    <td style="text-align:center"><?php  $m2= $row_pupil['mk2']; echo $m2; ?></td>
    <td style="text-align:center"><?php  echo $row_pupil['grd2']; ?></td>
    <td style="text-align:center"><?php  $m3= $row_pupil['mk3']; echo $m3; ?></td>
    <td style="text-align:center"><?php  echo $row_pupil['grd3']; ?></td>
    <td style="text-align:center"><?php  $m4= $row_pupil['mk4']; echo $m4; ?></td>
    <td style="text-align:center"><?php  echo $row_pupil['grd4']; ?></td>
    <td style="text-align:center"><?php  $m5= $row_pupil['mk5']; echo $m5; ?></td>
    <td style="text-align:center"><?php  echo $row_pupil['grd5']; ?></td>
    <td style="text-align:center"><?php  $m6= $row_pupil['mk6']; echo $m6; ?></td>
    <td style="text-align:center"><?php  echo $row_pupil['grd6']; ?></td>
    <td style="text-align:center"><?php $m7= $row_pupil['mk7'];  echo $m7;?></td>
    <td style="text-align:center"><?php  echo $row_pupil['grd7']; ?></td>
    <td style="text-align:center"><?php  $m = $m1 + $m2 + $m3 + $m4 + $m5 + $m6 + $m7; echo $m;  ?></td>
     <td style="text-align:center"><?php  $per = round(($m/9),2);  ?></td>
  </tr>
  <?php
  	$num++;
	}
	}
  ?>

</table>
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