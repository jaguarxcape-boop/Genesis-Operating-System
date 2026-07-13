<?php
include_once("../connections/connection.php");

	// get class from assessment form
		$class = $_POST['class'];
		$fdate = $_POST['fdate'];
		
		$day = substr($fdate,3,2);
		$month = substr($fdate,0,2);
		$yr = substr($fdate,6,4);
		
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
<title>full fees</title>


</head>

<body>

<!--<p align="center"> </p>-->
<table border="0" cellpadding="5" cellspacing="5">

<tr> <td>

<?php
	
$num = 0;
	while($row_pupil = mysql_fetch_array($query))
	{
	
	$num++;
	if($num % 8 == 0)
	
	
?>

<table border="1" width="350" style="border-style:solid; border-color:#009">
<tr>
<td>
<table width="100%" border="0" style="font-size:11px; font-family:'Trebuchet MS', Arial, Helvetica, sans-serif">
  <tr>
  <td  align="right">
  		<img src="../image/Jasikan Logo Logo 2.JPG" height="40" width="40" alt="school logo" />
  
        		JASIKAN ST. FRANCIS' COMPLEX SCHOOL</td>
    </tr>
     <tr>
     <td align="left" style="color:#009; font-weight:bold; text-decoration:underline">FULL FEES CARD</td>
    </tr>
   <tr>
     <td colspan="2"><br/><strong>Name of Pupil:</strong><?php  echo "  ". strtoupper($row_pupil['name']);?></td>
   </tr>
  	<tr>
    <td colspan="1" width="80%">
     <strong>Student ID:</strong><?php echo "  ". $row_pupil['regno']; ?> &nbsp; &nbsp; 
    <strong>Class:</strong> <?php  echo "  ".$class1; ?></td>
    <td rowspan="3"> 
    	<img src="../admission/viewpics.php?id=<?php echo $row_pupil['studid'];?>" alt="student picture" 
                height="60" width="60" id="pics"/>
    </td > 
    </tr>
   <tr>
    <td colspan="1"><br />
     <strong >Amount Paid:</strong> <?php  echo "  ". $row_pupil['amount_paid']; ?></td>
    </tr>
    </tr>
   <tr>
    <td colspan="1"><strong>Amount Left: </strong> <?php  echo "  ". $row_pupil['amount_left']; ?></td>
    </tr>
    <tr>
    <td colspan="2" style="color:#F00"><br />
     This card is valid until </td>
    
   <tr>
    <td colspan="2"><strong>
    <?php 
						switch($month)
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
							
						}
						
						
						echo " ". $month. " ". $day. ", ". $yr ;
						
	?>
     </strong>
    <br />
    Failure, the child should remain at home.
     </td>
    </tr> 
   
  
</table>
</td>
</tr>
</table>
</td>
<?php

if ($num %2 != 0)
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


	
}
?>
</table>

<p/>
</body>
</html>

