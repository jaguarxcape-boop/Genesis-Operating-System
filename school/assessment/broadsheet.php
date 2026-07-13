<?php
include_once("../connections/connection.php");

	// get class from assessment form
		$class = $_POST['class'];
		$csession = $_POST['sess'];
		if($class =='')
		{
			header("Location: broadsheet1.php"); exit;
		}
$qu_asses =mysql_query("SELECT session, year from schoolinfo.academic_year where session = '$csession'");
	$row_assess = mysql_fetch_array($qu_asses);
	
	
	$year = $row_assess['year'];
	
	$trm = substr($csession,4,1);
	
	$term = $trm;

	// get class
	$quclass = mysql_query("SELECT class from schoolinfo.class WHERE cid ='$class'");
	$row_class = mysql_fetch_array($quclass);	
	
	
						
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>broadsheet</title>
</head>

<body>
<div align="center" style="font-size:14px; font-weight:bold">
      <p>JASIKAN ST. FRANCIS' COMPLEX SCHOOL </p>
      <p>
      	BROAD SH
      	EET <?php 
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
        <?php  echo $row_class['class']; ?></p>
    </div>

<table width="100%" border="0">
  <tr>
    <td width="84%" rowspan="2">
    <table width="100%" border="1" style="font-size:10px; font-family:'Times New Roman', Times, serif" cellspacing="0" cellpadding="2">
  <tr style="font-weight:bold; background-color:#333; color:#FFF">
    <td width="3%">&nbsp; </td>
    <td width="40%">&nbsp;</td>
    <?php
	$ct_sub1 = mysql_query("SELECT code, substring(t1.subject_name,1,12) as sht from schoolinfo.subject as t1
							left JOIN schoolinfo.class as t2 on t2.deptid = t1.deptid
							where t2.cid = '$class' and t1.optional = 0") or die(mysql_error());
		
			while($tty = mysql_fetch_array($ct_sub1))
			{
	?>
    <td colspan="4"> <?php  echo strtoupper($tty['sht']); ?></td>
    <?php
			}
	?>
    </tr>
    <tr style="font-weight:bold; background-color:#333; color:#FFF">
    <td width="3%">No.</td>
    <td width="40%">Name of Pupil</td>
    <?php
		$ct_sub2 = mysql_query("SELECT code, substring(t1.subject_name,1,8) as sht from schoolinfo.subject as t1
							left JOIN schoolinfo.class as t2 on t2.deptid = t1.deptid
							where t2.cid = '$class' and t1.optional = 0") or die(mysql_error());
							
		while($grt = mysql_fetch_array($ct_sub2))
		{
	?>
    <td width="4%">C. Ex.</td>
    <td width="4%">EX</td>
      <td width="4%">TT</td>
      <td width="4%">GD.</td>
  	<?php
		}
	?>
  </tr>
  <?php
 
	// get pupils offerng the subject
	$qu_pupils = mysql_query("SELECT distinct(t1.studid) as idd,  concat(t2.lname, ' ', t2.fname, ' ', IFNULL(t2.mname, ' ') )
	 						as name FROM schoolassess.assessment as t1
							left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
							WHERE t1.session ='$csession' and  t1.cid='$class'
							order by t2.lname, t2.fname");
						
  	$num = 1;
	while($row_pupil = mysql_fetch_array($qu_pupils))
	{
	
  ?>
  <tr>
    <td><?php  echo $num;?></td>
    <td><?php  echo strtoupper($row_pupil['name']);?></td>
    <?php
			$stdd = $row_pupil['idd'];
	$ct_sub3 = mysql_query("SELECT code from schoolinfo.subject as t1
							left JOIN schoolinfo.class as t2 on t2.deptid = t1.deptid
							where t2.cid = '$class' and t1.optional = 0") or die(mysql_error());
							
		while($grt = mysql_fetch_array($ct_sub3))
		{
			$code = $grt['code'];
			
		// get pupils offerng the subject
	$qu_pupils1 = mysql_query("SELECT t1.studid, t1.code, t3.subject_name, t1.pclass, t1.texam, t1.total, t1.grade, t1.position 
							FROM schoolassess.assessment as t1
							left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
							left JOIN schoolinfo.subject as t3 on t3.code = t1.code
							WHERE t1.session ='$csession' and  t1.cid='$class' and t1.code = '$code' and t1.studid = '$stdd'
							order by t2.lname, t2.fname");
						
  	
	while($row_pupil1 = mysql_fetch_array($qu_pupils1))
	{
	?>
    <td style="text-align:center"><?php  echo $row_pupil1['pclass'];  ?></td>
    <td style="text-align:center"><?php  echo $row_pupil1['texam'];  ?></td>
    <td style="text-align:center"><?php  echo $row_pupil1['total'];  ?></td>
    <td style="text-align:center"><?php  echo $row_pupil1['grade'];  ?></td>

   <?php 
		}
		}
   ?> 
     </tr>
  <?php
  	$num++;
	}
  ?>

  </table>
  </td>
  </tr>
  </table>
<br style="page-break-after:always" />
<?php
	
	mysql_close($schoolcon);
	?>	
</body>
</html>