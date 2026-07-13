<?php
	include_once("../connections/connection.php");
	session_start();
	
	 $usid = $_SESSION['userid'];
  	 $name = $_SESSION['username'] ;
	//get form variables
	$receiptno = $_POST['receiptno'];
	
	$query = mysql_query("SELECT t1.studid, t1.fdate, t1.amount, t1.words, t1.receiptno, t2.amount_left, t4.class,pwords,
					concat(fname, ' ', IFNULL(mname, ' '),' ', lname) as name, t2.session, t1.amount, 
					t3.regno, t2.total_amount, t2.amount_paid
					 FROM schoolacc.fees_pay_tb as t1 
					left JOIN schoolacc.student_fees_list as t2 on t2.st_fees_id = t1.st_fees_id
					left JOIN schoolinfo.student_tb as t3 on t2.studid = t3.studid
					left JOIN schoolinfo.class as t4 on t4.cid = t2.cid
					where	t1.receiptno ='$receiptno'") or die(mysql_error());
	$row = mysql_fetch_array($query);
	
	//get academic year
	$qu_yr = mysql_query("SELECT year from schoolassess.current_session");
	$rw_yr = mysql_fetch_array($qu_yr);
	$scc = $rw_yr['year'];

?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Receipt</title>
<style type="text/css">
.cent {
	text-align: center;
}
.cent {
	font-weight: bold;
	font-size: 18px;
	color: #006;
}
.cent1 {
	font-weight: bold;
	font-size: 18px;
	color: #006;
	text-align:left;
}
.fg {
	font-size: 12px;
}


.st {
	font-weight: bold;  font-size:10.5;
}
.st {
	font-weight: bold;
}
.st {
	font-weight: bold;
}
.st {
	font-weight: bold;
}
.ltf {
	text-align: right;
}
.ltf {
	font-weight: bold;
}
</style>
</head>

<body>
<table width="95%" border="0" align="center" style="font-size:12; font-family:'Times New Roman', Times, serif"  >
  <tr>
    <td colspan="3" class="cent">JASIKAN ST. FRANCIS' COMPLEX SCHOOL</td>
  </tr>
  <tr>
    <td colspan="3" class="fg" ><table width="90%" border="0" align="center">
        <tr>
          <td width="45%">Tel: +233-242911808</td>
          <td width="30%" rowspan="4" align="left"><img src="../image/Jasikan Logo Logo 2.JPG" width="75" height="75" /></td>
          <td width="25%">P. O. Box 136</td>
        </tr>
        <tr>
          <td>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;+233-246504604</td>
          <td>Jasikan-Buem</td>
        </tr>
         <tr>
          <td>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;+233-243404027</td>
          <td>V/R, Ghana</td>
        </tr>
         <tr>
          <td>Email: jasikanstfrancis@yahoo.com </td>
          <td>&nbsp;</td>
        </tr>
        
    </table></td>
  </tr>
  <tr style="background-color:#006; color:#FFF">
    <td colspan="2"  >
    	Date: 
        
        <?php   
		
						$yr = substr($row['fdate'],0,4);
						$mt = substr($row['fdate'],5,2);
						$dy = substr($row['fdate'],8,2);
						
						switch($mt)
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
						
						
						echo " ". $month. " ". $dy. ", ". $yr ;
						
						?><br/>
        
     </td>
     <td width="62%"> Receipt No.: <?php echo $row['receiptno']; ?> </td>
  </tr>
  
  <tr>
    <td colspan="3" align="center" style="color:#006; font-size:16px; font-weight:bold; text-decoration:underline">Official Receipt </td>
  </tr>
  
   <tr>
    <td width="30%" height="26" class="st">Received from:</td>
    <td colspan="2" style=" font-size:13"><?php echo "<strong> ". $row['name'] . " </strong> with ID  <strong>". $row['regno']."</strong> of class <strong>". $row['class']. " </strong>"; ?></td>
  </tr>
   <tr>
    <td class="st" style=" font-size:13">The sum of:</td>
    <td colspan="2"><?php echo strtoupper($row['words']). " GHANA CEDIS ";
		if (($row['pwords']) =="Zero")
		{
			echo " ONLY";
		}
		else
		{
	 	 	echo " AND ". strtoupper($row['pwords']). " PESWAS ONLY"; 
		}
		?>
     </td>
  </tr>
   <tr>
    <td class="st">Being:</td>
    <td colspan="2" style=" font-size:13"><?php  
		$term = substr($row['session'],4,1);
		if($term ==1)
		{
			$tr = "FIRST TERM";
		}
		else if($term ==2)
		{
			$tr = "SECOND TERM";
		}
		else if($term ==3)
		{
			$tr = "THIRD TERM";
		}
		
		if($row['amount_left'] <= 0)
		{
			echo " FULL FEES FOR ". $tr ." ". $scc. " ACADEMIC YEAR";
		}
		else
		{
			echo " PART PAYMENT OF FEES FOR ". $tr . " ". $scc. " ACADEMIC YEAR";
		}
	?></td>
  </tr>
  <tr>
    <td colspan="3" class="st">Amount in Figures:<strong style="font-family:Arial, Helvetica, sans-serif font-size:13"> <?php  echo "   GH¢ ".$row['amount']; ?> </strong></td>
  </tr>
  <tr>
    <td colspan="3"><table width="95%" border="1" cellspacing="0" cellpadding="0">
      <tr>
        <th width="36%" scope="col">Description</th>
        <th scope="col" >Amount in Figures (GH¢)</th>
      </tr>
      <tr>
        <td>Amount Owed</td>
        <td width="28%" class="ltf"><?php  echo $row['total_amount'] ?></td>
        
      </tr>
      <tr>
        <td>Amount Paid</td>
        <td class="ltf"><?php echo $row['amount_paid']; ?></td>
        </tr>
      <tr>
        <td>Amount Left </td>
        <td class="ltf"><?php  echo $row['amount_left']; ?></td>
        </tr>
    </table></td>
  </tr>
  <tr>
    <td colspan="3" class="st">
      <?php
		$amt = $row['amount_left']; 
		if ($amt >= 0)
		{
			echo "Amount Left To Be Paid : ";
    
		}
		else 
		{
			echo "Credit Balance : ";
		}
	
	?>      <span style="font-family:Arial, Helvetica, sans-serif">
    <?php
	  echo "  GH¢ ";
	  
	  if ($amt >= 0)
	  {
		  echo $amt;
	  }
	  else
	  {
		  $rt = 0 - $amt;
		  echo $rt;
	  }
	  
	  ?></span> </td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp; </td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2" align="center"><span class="font_fot"> 
    .......................................................</span></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2" align="center"> <?php echo  strtoupper($name) ?></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2" class="cent"> Stamp: 1</td>
  </tr>
  <tr>
    <td colspan="3"  class="cent1">Stamp: 2 </td>
  </tr>
</table>
<?php
	
	mysql_close($schoolcon);
	?>	
</body>
</html>