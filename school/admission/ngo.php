<?php
include_once("../connections/connection.php");

	// get form elements
	$ngo = $_POST['ngo'];

	$qu_asses =mysql_query("SELECT session, term, year from schoolassess.current_session");
	$row_assess = mysql_fetch_array($qu_asses);
	
	$term = $row_assess['term'];
	//$csession = $row_assess['session'];
	$year = $row_assess['year'];
	
	$csession = '20133';
	
	// get pupils offerng the subject
	$qu_pupils = mysql_query("SELECT concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) as fulname, sex, regno, t3.class, 
							t1.studid
							from schoolinfo.student_tb as t1
							left JOIN schoolinfo.ngo_tb as t2 on t2.ngoid = t1.ngoid
							left JOIN schoolinfo.class as t3 on t3.cid = t1.class
							
							where t1.ngoid ='$ngo'  and transfere =0 and dead =0
							ORDER by t1.class, t1.lname, t1.fname");
					//and completed =0		
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>NGOS</title>
</head>

<body>
<div align="center" style="font-size:14px; font-weight:bold">
      <p>JASIKAN ST. FRANCIS' COMPLEX SCHOOL </p>
      <p>
      	A TOUCH OF LOVE FOUNDATION NGO CHILDREN <?php 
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
    <td width="9%">No.</td>
    <td width="35%">Name of Pupil</td>
    <td width="7%">Gender</td>
    <td width="9%">Class</td>
    <td width="8%">Repeated</td>
    <td width="15%">Reg. NO.</td>
    <td width="17%">Picture</td>
  </tr>
  <?php
  	$num = 1;
	while($row_pupil = mysql_fetch_array($qu_pupils))
	{
	
  ?>
  <tr>
    <td><?php  echo $num;?></td>
    <td><?php  echo strtoupper($row_pupil['fulname']);?></td>
    <td><?php  echo strtoupper($row_pupil['sex']);?></td>
    <td><?php  echo strtoupper($row_pupil['class']);?></td>
    <td>&nbsp;</td>
    <td><?php  echo strtoupper($row_pupil['regno']);?></td>
    <td>
    <img src="viewpics.php?id=<?php echo $row_pupil['studid'];?>" alt="student picture" 
                height="60" width="60" id="pics"/>
    </td>
  </tr>
  <?php
  	$num++;
	}
  ?>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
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