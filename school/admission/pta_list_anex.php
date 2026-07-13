<?php
include_once("../connections/connection.php");

	// get class from assessment form
		$class = $_POST['class'];
		
		if($class =='')
		{
			header("Location: full_fees_pay.php"); exit;
		}
$qu_asses =mysql_query("SELECT session, term, year from schoolassess.current_session");
	$row_assess = mysql_fetch_array($qu_asses);
	
	$term = $row_assess['term'];
	$csession = $row_assess['session'];
	$year = $row_assess['year'];
	
	
	$query = mysql_query("SELECT concat( t2.fname, ' ', IFNULL(t2.mname, ' '),' ',t2.lname) as name, t2.regno, t2.studid, t3.admission_no, t2.sex,t2.phone, t2.mobile
							 from schoolacc.student_fees_list as t1
							left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
							left JOIN schoolinfo.admission as t3 on t3.regno = t2.regno
							WHERE  t1.cid = '$class' and t1.session ='$csession' and transfere =0 and dead =0
							and completed =0
							order by t2.lname, t2.fname") or die(mysql_error());
						
						
						$qu_class = mysql_query("SELECT class from schoolinfo.class WHERE cid = '$class'");
						$rw_class = mysql_fetch_array($qu_class);
						$class1 = $rw_class['class'];
						
	
	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>Fees Payment</title>
</head>

<body>
<div align="center" style="font-size:14px; font-weight:bold">
<p>JASIKAN ST. FRANCIS' COMPLEX SCHOOL </p>
      <p>
      	LIST OF STUDENTS  IN <?php 
				
				 echo $class1 . "  =>> "; 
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
		echo " ".$year; ?>
      </p>
     
    </div>
<table width="100%" border="1" style="font-size:12px;" cellspacing="0" cellpadding="4">
  <tr style="font-weight:bold; background-color:#333; color:#FFF">
    <td width="6%">No.</td>
    <td width="35%">Name of Pupil</td>
    <td>Contact of Parent</td>
    <td>Name of Parent</td>
    <td width="16%"> Signature of Parent</td>
  </tr>
  <?php
  	$num = 1;
	while($row_pupil = mysql_fetch_array($query))
	{
	
  ?>
  <tr>
    <td><?php  echo $num;?></td>
    <td><?php  echo strtoupper($row_pupil['name']);?></td>
    <td><?php  echo strtoupper($row_pupil['sex']);?></td>
    <td><?php  echo strtoupper($row_pupil['phone']);?></td>
    <td><?php  echo strtoupper($row_pupil['studid']);?></td>
  </tr>
  <?php
  	$num++;
	}
  ?>
  <tr style="font-size:18px; font-weight:bold; font-style:normal">
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td width="11%">&nbsp;</td>
    <td width="32%">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
</table>
<?php
	
	mysql_close($schoolcon);
	?>	
</body>
</html>