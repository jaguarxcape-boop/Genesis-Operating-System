<?php
include_once("../connections/connection.php");

	// get class from assessment form
		$class = $_POST['session'];
		
		if($class =='')
		{
			header("Location: boarder22_1.php"); exit;
		}
$qu_asses =mysql_query("SELECT session, term, year from schoolassess.current_session");
	$row_assess = mysql_fetch_array($qu_asses);
	
	$term = $row_assess['term'];
	$csession = $row_assess['session'];
	$year = $row_assess['year'];
	
	
	$query = mysql_query("SELECT concat( t2.fname, ' ', IFNULL(t2.mname, ' '),' ',t2.lname) as name, t2.regno, t2.studid, t3.admission_no,
							 t2.sex,t2.phone, t2.mobile,  t4.class, t1.amount_left, t1.amount_paid, t1.total_amount
							 from schoolacc.student_fees_list as t1
							left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
							left JOIN schoolinfo.admission as t3 on t3.regno = t2.regno
							left JOIN schoolinfo. class as t4 on t4.cid = t1.cid
							WHERE  t2.daystatus = 'Boarder' and t1.session ='$class' and transfere =0 and dead =0
							and completed =0
							order by t2.class, t2.sex, t2.lname, t2.fname") or die(mysql_error());
						
						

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
      	LIST OF BOARDERS  FOR <?php 
				
				  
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
    <td width="8%">No.</td>
    <td width="38%">Name of Pupil</td>
    <td width="9%" align="center">Class</td>
    <td width="8%" align="center">Terms Fees</td>
    <td width="16%">Amount Paid</td>
    <td width="21%">Amount Left</td>
  </tr>
  <?php
  	$num = 1;
	while($row_pupil = mysql_fetch_array($query))
	{
	
  ?>
  <tr>
    <td><?php  echo $num;?></td>
    <td><?php  echo strtoupper($row_pupil['name']);?></td>
    <td align="center"><?php  echo $row_pupil['class'];?></td>
    <td align="center"><?php  echo $row_pupil['total_amount'];?></td>
    <td><?php  echo $row_pupil['amount_paid'];?></td>
    <td><?php  echo $row_pupil['amount_left'];?></td>
  </tr>  
  <?php
  	$num++;
	}
  ?>
  <tr style="font-size:18px; font-weight:bold; font-style:normal">
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td colspan="2" align="center">&nbsp;</td>
    <td colspan="2">&nbsp;</td>
  </tr>
</table>
<?php
	
	mysql_close($schoolcon);
	?>	
</body>
</html>