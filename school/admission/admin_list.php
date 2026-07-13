<?php
include_once("../connections/connection.php");

	// get form elements	
	$csession = $_POST['sess'];
	// year
	$qu_yr = mysql_query("SELECT year from schoolinfo.academic_year WHERE session ='$csession'");
	$ft_yr = mysql_fetch_array($qu_yr);
	$yr = $ft_yr['year'];
	$term = substr($csession, 4,1);
	
	// get pupils offerng the subject
$qu_pupils = mysql_query("SELECT t1.regno, concat(t1.lname, ' ', t1.fname,' ', IFNULL(t1.mname,' ')) as fulname, t3.class as tru_clas,
						t1.class,t2.doa,t1.sex, t1.entry_class,
						t2.admission_no, t1.guardian_name, t1.guardian_address, 
						t1.last_school, t1.dob
						from schoolinfo.student_tb as t1
						left JOIN schoolinfo.admission as t2 on t2.regno = t1.regno
						left JOIN schoolinfo.class as t3 on t3.cid = t1.class
						WHERE t2.session = '$csession'
						ORDER by t1.class, t1.lname, t1.fname");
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
      	ADMISSION LIST FOR <?php 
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
		echo " ".$yr. " ACADEMIC YEAR"; ?>
      </p>
      
    </div>
<table width="100%" border="1" style="font-size:12px" cellspacing="0" cellpadding="8">
  <tr style="font-weight:bold; background-color:#333; color:#FFF">
    <td width="10%">Admission No.</td>
    <td width="10%">Admission Date</td>
    <td width="27%">Name of Pupil</td>
    <td width="7%">Gender</td>
    <td width="18%">Name of Guardian</td>
    <td width="18%">Address</td>
    <td width="10%">Date of Birth</td>
    <td width="10%">Last School</td>
  </tr>
  <?php
  	$num = 1;
	while($row_pupil = mysql_fetch_array($qu_pupils))
	{
	
  ?>
  <tr>
    <td><?php  echo strtoupper($row_pupil['admission_no']);?></td>
    <td><?php  echo strtoupper($row_pupil['doa']);?></td>
    <td><?php  echo strtoupper($row_pupil['fulname']);?></td>
    <td><?php  echo strtoupper($row_pupil['sex']);?></td>
     <td><?php  echo strtoupper($row_pupil['guardian_name']);?></td>
    <td><?php  echo strtoupper($row_pupil['guardian_address']);?></td>
    <td><?php  echo strtoupper($row_pupil['dob']);?></td>
    <td><?php  echo strtoupper($row_pupil['last_school']);?></td>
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