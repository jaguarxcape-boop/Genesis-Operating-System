<?php
include_once("../connections/connection.php");

	// get class from assessment form
		$class = $_POST['class'];
		$csession = $_POST['sess'];
		
		if($class =='')
		{
			header("Location: class_position1.php"); exit;
		}
$qu_asses =mysql_query("SELECT  year from schoolinfo.academic_year	WHERE session = '$csession'");
	$row_assess = mysql_fetch_array($qu_asses);
	
	//$term = $row_assess['term'];
	//$csession = $row_assess['session'];
	
	
	$year = $row_assess['year'];
	
	$trm = substr($csession,4,1);
	
	$term = $trm;
	// get all subject in each class
	$query_class_subject = mysql_query("SELECT class from schoolinfo.class WHERE cid  = '$class'");
	$ft_class = mysql_fetch_array($query_class_subject);

	// get pupils offerng the subject
	$qu_pupils = mysql_query("SELECT concat(t2.lname, ' ', t2.fname, ' ', IFNULL(t2.mname, ' ')) as Sname,t1.total, t1.position
							from schoolassess.position as t1
							left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
							WHERE session = '$csession' and cid = '$class'
							order by t1.total desc ");
						
						
	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>position</title>
</head>

<body>
<div align="center" style="font-size:14px; font-weight:bold">
      <p>JASIKAN ST. FRANCIS' COMPLEX SCHOOL </p>
      <p>
      	CLASS POSITION <?php 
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
      <p >
      <?php
	 		echo $ft_class['class'];
	 
	  ?>
      </p>
    </div>

<table width="100%" border="0">
  <tr>
    <td width="84%" rowspan="2">
    <table width="100%" border="1" style="font-size:12px" cellspacing="0" cellpadding="2">
  <tr style="font-weight:bold; background-color:#333; color:#FFF">
    <td width="7%">No.</td>
    <td width="51%">Name of Pupil</td>
    <td width="20%" align="center">Total Marks</td>
    <td width="22%" align="center">Position</td>
  </tr>
  <?php
  	$num = 1;
	while($row_pupil = mysql_fetch_array($qu_pupils))
	{
	
  ?>
  <tr>
    <td><?php  echo $num;?></td>
    <td><?php  echo strtoupper($row_pupil['Sname']);?></td>
    <td style="text-align:center"><?php  echo $row_pupil['total'];  ?></td>
    <td style="text-align:center"><?php  echo $row_pupil['position'];  ?></td>
  </tr>
  <?php
  	$num++;
	}
  ?>

</table>
    </td>
    <td width="16%">
   
    </td>
  </tr>
  <tr>
    <td>
    
    
    </td>
  </tr>
</table>
<br style="page-break-after:always" />
<?php
	
	mysql_close($schoolcon);
	?>	
</body>
</html>