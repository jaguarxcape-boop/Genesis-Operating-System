<?php
include_once("../connections/connection.php");

	// get class from assessment form
		$class = $_POST['class'];
		$clfd = $_POST['classgt1'];
		if($class =='')
		{
			header("Location: .php"); exit;
		}
	
		
	$qu_asses =mysql_query("SELECT session, term, year from schoolassess.current_session");
	$row_assess = mysql_fetch_array($qu_asses);
	
	$term = $row_assess['term'];
	$csession = $row_assess['session'];
	$year = $row_assess['year'];
	$qu_cfs = mysql_query("SELECT clfd from schoolinfo.classified_cls WHERE cfid = '$clfd'");
						$rw_cfs = mysql_fetch_array($qu_cfs);
						$cfs = $rw_cfs['clfd'];
	if ($clfd == '')
		{
	$query = mysql_query("SELECT lname,  fname,  mname, regno,dob, t2.studid, t2.sex
							 from 
							 schoolinfo.student_tb as t2 
							WHERE  t2.class = '$class'  and transfere =0 and dead =0
							and completed =0
							order by lname, fname") or die(mysql_error());
						
		}
		else
		{
			$query = mysql_query("SELECT lname,  fname,  mname, regno,dob, t2.studid, t2.sex
							 from  schoolinfo.student_tb as t2 
							 WHERE  t2.class = '$class'  and transfere =0 and dead =0
							and completed =0 and t2.cfid = '$clfd'
							order by lname, fname") or die(mysql_error());
		}
		
		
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
				
			echo " FOR ";
		echo " ".$year. " ACADEMIC YEAR"; ?>
      </p>
      <p >      <?php  echo $class1 . " ". $cfs; ?></p>
    </div>
<table width="100%" border="1" style="font-size:12px;" cellspacing="0" cellpadding="8">
  <tr style="font-weight:bold; background-color:#333; color:#FFF">
    <td width="5%">No.</td>
    <td width="18%">Surname</td>
    <td width="17%">First Name</td>
    <td width="25%"> Other Name(s)</td>
    <td width="18%">Date of Birth</td>
    <td width="17%">Admission No.</td>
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
			if ($clfd == '')
		{
	$query = mysql_query("SELECT t2.lname,  t2.fname,  t2.mname, t2.regno,t2.dob, t2.studid, t2.sex, t1.admission_no
							 from 
							 schoolinfo.student_tb as t2
							left JOIN schoolinfo.admission as t1 on t1.regno = t2.regno
							WHERE  t2.class = '$class'  and transfere =0 and dead =0
							and completed =0 and sex = '$sx'
							order by lname, fname") or die(mysql_error());
						
		}
		else
		{
			$query = mysql_query("SELECT t2.lname,  t2.fname,  t2.mname, t2.regno,t2.dob, t2.studid, t2.sex,  t1.admission_no
							 from  schoolinfo.student_tb as t2
							 left JOIN schoolinfo.admission as t1 on t1.regno = t2.regno 
							 WHERE  t2.class = '$class'  and transfere =0 and dead =0
							and completed =0 and t2.cfid = '$clfd' and sex = '$sx'
							order by lname, fname") or die(mysql_error());
		}
		
		
						$qu_class = mysql_query("SELECT class from schoolinfo.class WHERE cid = '$class'");
						$rw_class = mysql_fetch_array($qu_class);
						$class1 = $rw_class['class'];
						
 ?>
  <tr>
    <td colspan="4"><strong>
      <?php   echo " GENDER: " . $gender;  ?>
    </strong></td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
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
    <td><?php  
						$yr = substr($row_pupil['dob'],0,4);
						$mt = substr($row_pupil['dob'],5,2);
						$dy = substr($row_pupil['dob'],8,2);
						
						switch($mt)
						{
							case 1:
							$month = "JANUARY";
							break;
							case 2:
							$month = "FEBRUARY";
							break;
							case 3:
							$month = "MARCH";
							break;
							case 4:
							$month = "APRIL";
							break;
							case 5:
							$month = "MAY";
							break;
							case 6:
							$month = "JUNE";
							break;
							case 7:
							$month = "JULY";
							break;
							case 8:
							$month = "AUGUST";
							break;
							case 9:
							$month = "SEPTEMBER";
							break;
							case 10:
							$month = "OCTOBER";
							break;
							case 11:
							$month = "NOVEMBER";
							break;
							case 12:
							$month = "DECEMBER";
							break;
							default:
							$month = '';
							break;
							
						}
						
						
						echo " ". $month. " ". $dy. ", ". $yr ;
						
						
						 ?></td>
    <td> <?php echo strtoupper($row_pupil['admission_no']); ?></td>
  </tr>
  <?php
  	$num++;
	}
	}
  ?>
  <tr style="font-size:18px; font-weight:bold; font-style:normal">
    <td>&nbsp;</td>
    <td>&nbsp;</td>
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