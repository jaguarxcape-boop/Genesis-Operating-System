<?php
include_once("../connections/connection.php");

	// get class from assessment form
		$studid = $_POST['studid'];
		
		if($studid =='')
		{
			header("Location: each_pupil_fees.php"); exit;
		}
$qu_asses =mysql_query("SELECT session, term, year from schoolassess.current_session");
	$row_assess = mysql_fetch_array($qu_asses);
	
	$term = $row_assess['term'];
	$csession = $row_assess['session'];
	$year = $row_assess['year'];
	
	
	$result = "SELECT fdate, amount, receiptno, concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) 
						as name, regno from schoolacc.fees_pay_tb as t1 
						left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
						WHERE t1.session = '$csession' and t2.regno='$studid'";
						
						
		$query	=	mysql_query($result) or die(mysql_error());
		$query1	=	mysql_query($result) or die(mysql_error());
		$rw_name = mysql_fetch_array($query1);
	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>Full fees</title>
</head>

<body>
<div align="center" style="font-size:14px; font-weight:bold">
<p>JASIKAN ST. FRANCIS' COMPLEX SCHOOL </p>
      <p>
      	FEES PAYMENT FOR &quot; <?php echo " ".$rw_name['name']. " ";  ?> &quot; FOR <?php 
				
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
     
    </div>
<table width="100%" border="1" style="font-size:12px" cellspacing="0" cellpadding="8">
  <tr style="font-weight:bold; background-color:#333; color:#FFF">
    <td width="6%">No.</td>
    <td width="60%">Date</td>
    <td width="20%">Receipt No.</td>
    <td width="14%">Amount Paid</td>
  </tr>
  <?php
  	$num = 1;
	while($row_pupil = mysql_fetch_array($query))
	{
	
  ?>
  <tr>
    <td><?php  echo $num;?></td>
    <td><?php  echo $row_pupil['fdate'];?></td>
    <td><?php echo $row_pupil['receiptno']; ?></td>
    <td><?php  echo $row_pupil['amount']; ?></td>
  </tr>
  <?php
  	$num++;
	}
  ?>
  <tr style="font-size:18px; font-weight:bold">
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