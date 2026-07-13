<?php
include_once("../connections/connection.php");

	// get class from assessment form
		$class = $_POST['class'];
		$csession = $_POST['sess'];
		
		
	$qu_asses =mysql_query("SELECT session,  year from schoolinfo.academic_year
							WHERE session = '$csession'");
	$row_assess = mysql_fetch_array($qu_asses);
	
	
	$year = $row_assess['year'];
	
	
	$query = mysql_query("SELECT distinct(t1.studid), lname,  fname,  mname, regno
							from schoolassess.teacher_remarks as t1
							left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
							WHERE  t1.cid = '$class' and t1.session = '$csession' and transfere =0 and dead =0
							and completed = 0 and t1.promot = '19'
							order by lname, fname") or die(mysql_error());
						
						
						$qu_class = mysql_query("SELECT class from schoolinfo.class WHERE cid = '$class'");
						$rw_class = mysql_fetch_array($qu_class);
						$class1 = $rw_class['class'];
						
	
	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>student List</title>
</head>

<body>
<div align="center" style="font-size:14px; font-weight:bold">
<p>JASIKAN ST. FRANCIS' COMPLEX SCHOOL </p>
      <p>
      	LIST OF PUPILS FOR <?php 
				
			echo " B. E. C. E ";
		echo " ".$year. " ACADEMIC YEAR"; ?>
      </p>
      <p >      <?php  echo $class1; ?></p>
    </div>
<table width="100%" border="1" style="font-size:12px;" cellspacing="0" cellpadding="8">
  <tr style="font-weight:bold; background-color:#333; color:#FFF">
    <td width="5%">No.</td>
    <td width="17%">Surname</td>
    <td width="18%">First Name</td>
    <td width="24%"> Other Name(s)</td>
  </tr>
  <?php
  	$num = 1;
	while($row_pupil = mysql_fetch_array($query))
	{
	
  ?>
  <tr>
    <td><?php  echo $num;?></td>
    <td><?php  echo strtoupper($row_pupil['lname']);?></td>
    <td><?php echo strtoupper($row_pupil['fname']); ?></td>
    <td><?php  echo strtoupper($row_pupil['mname']); ?></td>
  </tr>
  <?php
  	$num++;
	}
  ?>
  <tr style="font-size:18px; font-weight:bold; font-style:normal">
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
</table>
<?php
	
	mysql_close($schoolcon);
	?>	
</body>
</html>