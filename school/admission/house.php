<?php
include_once("../connections/connection.php");

	// get form elements	
	$husn = $_POST['hus'];
	// year
	
	
	// get pupils offerng the subject
$qu_pupils = mysql_query("SELECT t1.regno, concat(t1.lname, ' ', t1.fname,' ', IFNULL(t1.mname,' ')) as fulname, t3.class as tru_clas,
						t1.class,t1.sex, t1.levelid from schoolinfo.student_tb as t1
						left JOIN schoolinfo.class as t3 on t3.cid = t1.class
						WHERE t1.houseid = '$husn' and t1.transfere = 0 and completed = 0
						ORDER by t1.levelid, t1.class, t1.lname, t1.fname")or die(mysql_error());
						
	// get house 
	$hes_qu = mysql_query("SELECT houseid, hname from schoolinfo.house_tb WHERE houseid = '$husn'") or die(mysql_error());
	$hes_ft = mysql_fetch_array($hes_qu);
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>House</title>
</head>

<body>
<div align="center" style="font-size:14px; font-weight:bold">
      <p>JASIKAN ST. FRANCIS' COMPLEX SCHOOL </p>
      <p>
      	<?php echo strtoupper($hes_ft['hname']) . " "; ?>LIST      </p>
      
</div>
<table width="100%" border="1" style="font-size:12px" cellspacing="0" cellpadding="8">
  <tr style="font-weight:bold; background-color:#333; color:#FFF">
    <td width="7%">No.</td>
    <td width="42%">Name of Pupil</td>
    <td width="18%">Reg. NO.</td>
    <td width="10%">Gender</td>
    <td width="12%">Class</td>
  </tr>
  <?php
  	$num = 1;
	while($row_pupil = mysql_fetch_array($qu_pupils))
	{
	
  ?>
  <tr>
    <td><?php  echo $num;?></td>
    <td><?php  echo strtoupper($row_pupil['fulname']);?></td>
     <td><?php  echo strtoupper($row_pupil['regno']);?></td>
    <td><?php  echo strtoupper($row_pupil['sex']);?></td>
    <td><?php  echo strtoupper($row_pupil['tru_clas']);?></td>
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