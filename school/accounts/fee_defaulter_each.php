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
	
	
	$query = mysql_query("SELECT concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) as name, regno,
										t1.amount_left,t1.amount_paid, t1.studid from schoolacc.student_fees_list as t1
										left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
										WHERE t1.full = 0 and t1.cid = '$class' and session ='$csession' and transfere =0 and  dead =0
										order by lname, fname") or die(mysql_error());
						
						
						$qu_class = mysql_query("SELECT class from schoolinfo.class WHERE cid = '$class'");
						$rw_class = mysql_fetch_array($qu_class);
						$class1 = $rw_class['class'];
	$query_total = mysql_query("SELECT sum(amount_paid) as paid, sum(total_amount) as total, sum(amount_left) as amft from
								schoolacc.student_fees_list as t1
								left JOIN schoolinfo.class as t2 on t2.cid = t1.cid
								left join schoolinfo.student_tb as t3 on t1.studid = t3.studid
								WHERE t1.full = 0 and t1.cid = '$class' and session ='$csession' AND transfere =0 and dead =0") or die(mysql_error());
	$row_total = mysql_fetch_assoc($query_total);
	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>fees defaulters</title>
</head>

<body>
<table border="0" >

<tr> <td>
<?php
  	$num = 0;
	while($row_pupil = mysql_fetch_array($query))
	{
	$num++;
  ?>
<table border="1" width="300" bordercolor="#000000">
<tr> <td>
<table width="100%" border="0" style="font-size:12px" cellspacing="0" cellpadding="8">
   
 
  <tr>
    <td><strong>JASIKAN ST. FRANCIS' COMPLEX SCHOOL </strong></td>
    </tr>
    <tr>
    <td style="text-decoration:underline"><strong>DEMAND FOR FEES</strong></td></tr>
    <tr>
  <tr>
    <td><strong>Name of Pupil:</strong><?php  echo "  ". strtoupper($row_pupil['name']);?></td></tr>
    <tr>
    <td><strong>Student ID:</strong><?php echo "  ". $row_pupil['regno']; ?> &nbsp; &nbsp; 
    <strong>Class:</strong> <?php  echo "  ".$class1; ?></td></tr>
    <tr>
    <td><strong >Amount Paid:</strong> <?php  echo "  ". $row_pupil['amount_paid']; ?></td></tr>
    <tr>
    <td><strong>Amount Left: </strong> <?php  echo "  ". $row_pupil['amount_left']; ?></td>
  </tr>
 
</table>
</td>
</tr>
</table>
</td>
<?php
if($num % 2 !=0)
{
?>
<td>
<?php
}
else
{
?>
</tr>
<tr><td>
<?php
}

?>
</tr>
</table> 

<?php
  	
	}
  ?>
<?php
	
	mysql_close($schoolcon);
	?>	
</body>
</html>