<?php
include_once("../connections/connection.php");

	// get class from assessment form
		$class = $_POST['class'];
		
		if($class =='')
		{
			header("Location: full_fees_pay.php"); exit;
		}

	/////////////////////
	$cls = mysql_query("SELECT  levelid from schoolinfo.class
									where  cid = '$class'");
				$scls = mysql_fetch_array($cls);
				$lv = $scls['levelid'];
				
				
				/////////////////////////
				
					
					$qu_asses =mysql_query("SELECT session, term, year from schoolassess.current_session");
	$row_assess = mysql_fetch_array($qu_asses);
	
	$term = $row_assess['term'];
	$csession = $row_assess['session'];
	$year = $row_assess['year'];
				
	
$query = mysql_query("SELECT concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) as name, regno,
				t1.amount_left,t1.amount_paid, t1.studid from schoolacc.student_fees_list as t1
				left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
				WHERE t1.full = 0 and t2.daystatus = '$class' and session ='$csession' and 
				transfere =0 and  dead =0 and completed = 0
				order by lname, fname") or die(mysql_error());
						
						
			$qu_class = mysql_query("SELECT class from schoolinfo.class WHERE cid = '$class'");
			$rw_class = mysql_fetch_array($qu_class);
			$class1 = $rw_class['class'];
	$query_total = mysql_query("SELECT sum(amount_paid) as paid, sum(total_amount) as total, sum(amount_left) as amft from
								schoolacc.student_fees_list as t1
								left JOIN schoolinfo.class as t2 on t2.cid = t1.cid
								left join schoolinfo.student_tb as t3 on t1.studid = t3.studid
								WHERE t1.full = 0 and t3.daystatus = '$class' and session ='$csession' AND transfere =0 and dead =0") or die(mysql_error());
	$row_total = mysql_fetch_assoc($query_total);
	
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
      	LIST OF FEES DEFAULTERS IN <?php 
				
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
      <p >      <?php  echo $class1; ?></p>
    </div>
<table width="100%" border="1" style="font-size:12px" cellspacing="0" cellpadding="4">
  <tr style="font-weight:bold; background-color:#333; color:#FFF">
    <td width="6%">No.</td>
    <td width="60%">Name of Pupil</td>
    <td width="20%">Student ID</td>
    <td width="14%">Amount Paid</td>
    <td> Amount Left</td>
  </tr>
  <?php
  	$num = 1;
	while($row_pupil = mysql_fetch_array($query))
	{
	
  ?>
  <tr>
    <td><?php  echo $num;?></td>
    <td><?php  echo strtoupper($row_pupil['name']);?></td>
    <td><?php echo $row_pupil['regno']; ?></td>
    <td><?php  echo $row_pupil['amount_paid']; ?></td>
    <td> <?php  echo $row_pupil['amount_left']; ?></td>
  </tr>
  <?php
  	$num++;
	}
  ?>
  <tr style="font-size:18px; font-weight:bold">
    <td>&nbsp;</td>
    <td>Total </td>
    <td>&nbsp;</td>
    <td><?php  echo $row_total['paid'];  ?></td>
    <td><?php  echo $row_total['amft'];  ?></td>
  </tr>
</table>
<?php
	
	mysql_close($schoolcon);
	?>	
</body>
</html>