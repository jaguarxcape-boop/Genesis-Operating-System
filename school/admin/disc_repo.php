<?php
include_once("../connections/connection.php");

	// get class from assessment form
		
		$csession  = $_POST['session'];
		
		if($csession =='')
		{
			header("Location: disc_repo1.php"); exit;
		}
$qu_asses =mysql_query("SELECT session,  year from schoolinfo.academic_year WHERE session = '$csession'") or die(mysql_error());
	$row_assess = mysql_fetch_array($qu_asses);
	
	$term = substr($csession, 4,1);
	$year = $row_assess['year'];
	
	
	// get pupils offerng the subject
	$qu_pupils = mysql_query("SELECT concat(fname, ' ', lname, ' ', IFNULL(mname, ' ')) as fulnm, t3.punishment, t4.reason, t5.remarks, 
							t2.pdate, concat(t6.class, ' ', t7.clfd) as cld
							from schoolinfo.student_tb as t1
							left JOIN schoolinfo.disciplanary as t2 on t2.studid = t1.studid
							left JOIN schoolinfo.punishment as t3 on t3.pid =t2.pid
							left JOIN schoolinfo.punishment_reason as t4 on t4.rid = t2.rid
							left JOIN schoolinfo.punishment_remark as t5 on t5.mkid = t2.mkid
							left JOIN schoolinfo.class as t6 on t6.cid = t1.class
							left JOIN schoolinfo.classified_class as t7 on t7.cfid = t1.cfid
							WHERE t2.session = '$csession'
							order by t1.class, t7.cfid, t2.pdate");
	//get school name;
	$sch_query = mysql_query("SELECT school_name from schoolinfo.school_data") or die(mysql_error());
	$sch_fetch = mysql_fetch_array($sch_query);
	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>disciplinary</title>
</head>

<body>
<div align="center" style="font-size:14px; font-weight:bold">
  <p><?php echo  $sch_fetch['school_name']; ?> </p>
      <p>
      	STUDENT DISCIPLINARY RECORD <?php 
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
<table width="100%" border="1" style="font-size:12px" cellspacing="0" cellpadding="2">
  <tr style="font-weight:bold; background-color:#333; color:#FFF">
    <td width="7%">No.</td>
    <td width="36%">Name of Pupil</td>
    <td width="7%">Class</td>
    <td width="20%">Type of Punishment</td>
    <td width="12%">Reason</td>
    <td width="9%">Remarks</td>
    <td width="9%">Date</td>
  </tr>
  <?php
  	$num = 1;
	while($row_pupil = mysql_fetch_array($qu_pupils))
	{
	
  ?>
  <tr>
    <td><?php  echo $num;?></td>
    <td><?php  echo strtoupper($row_pupil['fulnm']);?></td>
    <td><?php  echo strtoupper($row_pupil['cld']);?></td>
    <td><?php  echo strtoupper($row_pupil['punishment']);?></td>
    <td><?php  echo strtoupper($row_pupil['reason']);?></td>
    <td><?php  echo strtoupper($row_pupil['remarks']);?></td>
    <td><?php  echo strtoupper($row_pupil['pdate']);?></td>
  </tr>
  <?php
  	$num++;
	}
  ?>
 
</table>
<?php
	
	mysql_close($schoolcon);
	?>	
</body>
</html>