<?php
include_once("../connections/connection.php");

	// get form data
		$class = $_POST['class'];
		$dept = $_POST['dept'];
		$csession = $_POST['sess'];
		
		if($csession =='')
		{
			header("Location: student_book_view1.php"); exit;
		}

	
	
	// get pupils offerng the subject
	$qu_pupils = mysql_query("SELECT concat(lname, ' ',fname , ' ', IFNULL(mname, ' ')) as fulnm,t1.studid, eng, math, soc, sci, rme, bdt,
							ict, frn, twi, dic, atls, oth1, oth2, oth3, oth4, oth5, oth6, oth7, oth8, oth9, oth10 
							from schoolinfo.student_book as t1
							left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
							WHERE year = '$csession' and cid  = '$class' and t2.cfid = '$dept'
							order by lname, fname") or die(mysql_error());
	//get school name;
	$sch_query = mysql_query("SELECT school_name from schoolinfo.school_data") or die(mysql_error());
	$sch_fetch = mysql_fetch_array($sch_query);
	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>books</title>
</head>

<body>
<div align="center" style="font-size:14px; font-weight:bold">
  <p><?php echo  $sch_fetch['school_name']; ?> </p>
      <p>
      	BOOKS GIVEN TO STUDENTS IN <?php 
			
		echo " ".$csession. " ACADEMIC YEAR"; ?>
      </p>
</div>
<table width="100%" border="1" style="font-size:12px" cellspacing="0" cellpadding="2">
  <tr style="font-weight:bold; background-color:#333; color:#FFF">
    <td width="2%">No.</td>
    <td width="18%">Name of Pupil</td>
    <td width="6%">Math</td>
    <td width="10%">Eng</td>
    <td width="7%">Soc</td>
    <td width="8%">Sci</td>
    <td width="7%">RME</td>
    <td width="4%">BDT</td>
    <td width="5%">ICT</td>
    <td width="5%">FRE</td>
    <td width="6%">Twi</td>
    <td width="7%">Dict</td>
    <td width="5%">Atlas</td>
    <td width="4%">oth1</td>
    <td width="6%">oth2</td>
  </tr>
  <?php
  	$num = 1;
	while($row_pupil = mysql_fetch_array($qu_pupils))
	{
	
  ?>
  <tr>
    <td><?php  echo $num;?></td>
    <td><?php  echo strtoupper($row_pupil['fulnm']);?></td>
    <td><?php  echo strtoupper($row_pupil['math']);?></td>
    <td><?php  echo strtoupper($row_pupil['eng']);?></td>
    <td><?php  echo strtoupper($row_pupil['soc']);?></td>
    <td><?php  echo strtoupper($row_pupil['sci']);?></td>
    <td><?php  echo strtoupper($row_pupil['rme']);?></td>
    <td><?php  echo strtoupper($row_pupil['bdt']);?></td>
    <td><?php  echo strtoupper($row_pupil['ict']);?></td>
    <td><?php  echo strtoupper($row_pupil['frn']);?></td>
    <td><?php  echo strtoupper($row_pupil['twi']);?></td>
    <td><?php  echo strtoupper($row_pupil['dic']);?></td>
    <td><?php  echo strtoupper($row_pupil['atls']);?></td>
    <td><?php  echo strtoupper($row_pupil['oth1']);?></td>
    <td><?php  echo strtoupper($row_pupil['oth2']);?></td>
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