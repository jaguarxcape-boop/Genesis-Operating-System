<?php
include_once("../connections/connection.php");

	//get variables
	$mysess = $_POST['session'];
		
	// get other fees variables
	$fees_variabls = mysql_query("SELECT session,oth1, oth2,oth3, oth4, oth5, oth6, oth7, oth8, oth9, oth10, oth11, oth12
								from 	schoolacc.suplent_head");
	$fetch_fees = mysql_fetch_array($fees_variabls);
	
	//get year
	$ses_query = mysql_query("SELECT * from schoolinfo.academic_year
								WHERE session = '$mysess'");
	$fetch_ses = mysql_fetch_array($ses_query);
	$row_ses = $fetch_ses['year'];
	
	// get level from database
		$queylevel = mysql_query("SELECT levelid, level from schoolinfo.level");
	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>spats</title>
<style type="text/css">
.me1 td{padding:1%; font-size:13px; font-weight:bold; color:#FFF; background-color:#0CC }
</style>

<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		 
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
                                        
                                        		
 
                                          <td width="78%" class="main_content">
                                                	
                                                    
                                              <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                               		  <tr class="me">
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;">STUDENTS BILLING SYSTEM ( SET <?php 
			$gt_se = substr($mysess,4,1);
			if($gt_se == 1)
			{
			$tse = "FIRST";
			}
			else if($gt_se == 2)
			{
			$tse = "SECOND";
			}
			else if($gt_se == 3)
			{
			$tse = "THIRD";
			}
		
			
				
		 echo " ". $row_ses. "  ". $tse ." SUPPLEMENTARY FEES )" ;  ?></td> </tr>
                                                      <tr>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">
    <?php
		if(isset($_POST['send']))
		{
			//get variabls
			$csess  = $_POST['session'];
			$level = $_POST['level'];
			$oth1 = $_POST['soth1'];
			$oth2 = $_POST['soth2'];
			$oth3 = $_POST['soth3'];
			$oth4 = $_POST['soth4'];
			$oth5 = $_POST['soth5'];
			$oth6 = $_POST['soth6'];
			$oth7 = $_POST['soth7'];
			$oth8 = $_POST['soth8'];
			$oth9 = $_POST['soth9'];
			$oth10 = $_POST['soth10'];
			$oth11 = $_POST['soth11'];
			$oth12 = $_POST['soth12'];
			$num1 = trim($_POST['num1']);
			$num2 = trim($_POST['num2']);
			$num3 = trim($_POST['num3']);
			$num4 = trim($_POST['num4']);
			$num5 = trim($_POST['num5']);
			$num6 = trim($_POST['num6']);
			$num7 = trim($_POST['num7']);
			$num8 = trim($_POST['num8']);
			$num9 = trim($_POST['num9']);
			$num10 = trim($_POST['num10']);
			$num11 = trim($_POST['num11']);
			$num12 = trim($_POST['num12']);
			
			
			$total_fees =  $oth1 + $oth2 + $oth3 + $oth4 + $oth5 + $oth6
							+ $oth7 + $oth8 + $oth9 + $oth10 + $oth11 + $oth12;
							 
						
			$prevent_duplicate_query = mysql_query("SELECT * from schoolacc.term_suplent as t1
													WHERE session = '$csess' and levelid ='$level';");
			if (mysql_num_rows($prevent_duplicate_query) == 1)
			{
				// update terms_fees table
				$udate_query = mysql_query("UPDATE schoolacc.term_suplent
									set oth1 = '$oth1', oth2 = '$oth2',oth3 = '$oth3', oth4 = '$oth4',
									oth5 = '$oth5', oth6 = '$oth6', oth7 = '$oth7', oth8 = '$oth8',	oth9 = '$oth9', oth10 = '$oth10',
									oth11 = '$oth11', oth12 = '$oth12', sup_total = '$total_fees', 
									num1 = '$num1', num2 = '$num2', num3 = '$num3', num4 = '$num4', num5 = '$num5', num6 = '$num6',
									num7 = '$num7', num8 = '$num8', num9 = '$num9', num10 = '$num10', num11 = '$num11', num12 = '$num12'
									WHERE session = '$csess' and levelid ='$level' ") or die(mysql_error());
			}
			else
			{
			//insert into terms_fees table
			$insert_query = mysql_query("insert into schoolacc.term_suplent
							(session,oth1, oth2,oth3, oth4, oth5, oth6, oth7, oth8, oth9, oth10, oth11, oth12, sup_total, levelid, 
							num1, num2, num3, num4, num5, num6, num7, num8, num9, num10, num11, num12)
							values('$csess','$oth1','$oth2','$oth3','$oth4','$oth5','$oth6','$oth7','$oth8','$oth9',
							'$oth10','$oth11','$oth12', '$total_fees','$level',
							'$num1', '$num2', '$num3', '$num4', '$num5', '$num6','$num7', '$num8', '$num9', '$num10', '$num11', '$num12')")
							or die(mysql_error());
			}
			
			echo "TOTAL SUPPLEMENTARY FEES FOR " .$row_ses. "  ". $tse ." TERM FEES ". "  ==>> ". " is ". $total_fees ; 
		}
	?>
                                                        
                                                        </td> 
                                                </tr>
      <form name="frm" action="" method="post">                                        
         <tr>
          <td width="22%" class="gred">Level</td> <td colspan="2"><select name="level"  required= "required">
             <option value=""> --Select Level-- </option>
             
             <?php
		  while($rowdept = mysql_fetch_array($queylevel))
		  {
		 ?>
             <option value="<?php  echo $rowdept['levelid'];?>"> <?php  echo $rowdept['level'];?></option>
             
             <?php
		  }
		  
		  ?>
             </select>
             <input type="hidden" value="<?php  echo $mysess; ?>" name="session" />
             </td></tr>      
          
   		  <?php
		  	if($fetch_fees['oth1'] !='')
			{
		  ?>
          <tr>
          <td width="22%" class="gred"><?php  echo $fetch_fees['oth1']?></td> 
          <td colspan="2">    <input type="text" name="soth1" />
          
          &nbsp; &nbsp;&nbsp;&nbsp; &nbsp;&nbsp;
          Quantity
          &nbsp;&nbsp;
          	<input type="text" size="8" name="num1" />
            
            </td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='soth1' value='0'>";
				echo  "<input type='hidden' size='8' name='num1' />";
			}
			if($fetch_fees['oth2'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"><?php  echo $fetch_fees['oth2'];?></td> 
          <td colspan="2">    <input type="text" name="soth2" /> 
          
          &nbsp; &nbsp;&nbsp;&nbsp; &nbsp;&nbsp;
          Quantity
          &nbsp;&nbsp;
          	<input type="text" size="8" name="num2" />
          	</td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='soth2' value='0'>";
				echo  "<input type='hidden' size='8' name='num2' />";
			}

			if($fetch_fees['oth3'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth3'];?></td> 
          <td colspan="2">    <input type="text" name="soth3" /> 	
          &nbsp; &nbsp;&nbsp;&nbsp; &nbsp;&nbsp;
          Quantity
          &nbsp;&nbsp;
          	<input type="text" size="8" name="num3" />
          </td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='soth3' value='0'>";
				echo  "<input type='hidden' size='8' name='num3' />";
			}

			if($fetch_fees['oth4'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth4'];?></td> 
          <td colspan="2">    <input type="text" name="soth4" /> 
          	&nbsp; &nbsp;&nbsp;&nbsp; &nbsp;&nbsp;
            Quantity
            &nbsp; &nbsp;
          	<input type="text" size="8" name="num4" />
          	</td>
          </tr>
          <?php 
			}
			else
			{
				echo "<input type='hidden' name='soth4' value='0'>";
				echo  "<input type='hidden' size='8' name='num4' />";
			}

			if($fetch_fees['oth5'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth5'];?></td> 
          <td colspan="2">    <input type="text" name="soth5" /> 	
          &nbsp; &nbsp;&nbsp;&nbsp; &nbsp;&nbsp;
            Quantity
            &nbsp; &nbsp;
          	<input type="text" size="8" name="num5" />
          </td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='soth5' value='0'>";
				echo  "<input type='hidden' size='8' name='num5' />";
			}

			if($fetch_fees['oth6'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth6'];?></td> 
          <td colspan="2">    <input type="text" name="soth6" /> 	
          &nbsp; &nbsp;&nbsp;&nbsp; &nbsp;&nbsp;
            Quantity
            &nbsp; &nbsp;
          	<input type="text" size="8" name="num6" />
          </td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='soth6' value='0'>";
				echo  "<input type='hidden' size='8' name='num6' />";
			}

			if($fetch_fees['oth7'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth7'];?></td> 
          <td colspan="2">    <input type="text" name="soth7" /> 
          &nbsp; &nbsp;&nbsp;&nbsp; &nbsp;&nbsp;
            Quantity
            &nbsp; &nbsp;
          	<input type="text" size="8" name="num7" />
          	</td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='soth7' value='0'>";
				echo  "<input type='hidden' size='8' name='num7' />";
			}

			if($fetch_fees['oth8'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth8'];?></td> 
          <td colspan="2">    <input type="text" name="soth8" /> 
          
          &nbsp; &nbsp;&nbsp;&nbsp; &nbsp;&nbsp;
            Quantity
            &nbsp; &nbsp;
          	<input type="text" size="8" name="num8" />
          	</td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='soth8' value='0'>";
				echo  "<input type='hidden' size='8' name='num8' />";
			}

		  if($fetch_fees['oth9'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth9'];?></td> 
          <td colspan="2">    <input type="text" name="soth9" /> 	
          &nbsp; &nbsp;&nbsp;&nbsp; &nbsp;&nbsp;
            Quantity
            &nbsp; &nbsp;
          	<input type="text" size="8" name="num9" />
          </td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='soth9' value='0'>";
				echo  "<input type='hidden' size='8' name='num9' />";
			}

		  if($fetch_fees['oth10'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth10'];?></td> 
          <td colspan="2">    <input type="text" name="soth10" /> 	
          
          &nbsp; &nbsp;&nbsp;&nbsp; &nbsp;&nbsp;
            Quantity
            &nbsp; &nbsp;
          	<input type="text" size="8" name="num10" />
          </td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='soth10' value='0'>";
				echo  "<input type='hidden' size='8' name='num10' />";
			}

		  if($fetch_fees['oth11'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth11'];?></td> 
          <td colspan="2">    <input type="text" name="soth11" /> 	
          &nbsp; &nbsp;&nbsp;&nbsp; &nbsp;&nbsp;
            Quantity
            &nbsp; &nbsp;
          	<input type="text" size="8" name="num11" />
          </td>
          </tr>
          <?php
			}
			else 
			{
				echo "<input type='hidden' name='soth11' value='0'>";
				echo  "<input type='hidden' size='8' name='num11' />";
			}

		  if($fetch_fees['oth12'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth12'];?></td> 
          <td colspan="2">    <input type="text" name="soth12" /> 	
          &nbsp; &nbsp;&nbsp;&nbsp; &nbsp;&nbsp;
            Quantity
            &nbsp; &nbsp;
          	<input type="text" size="8" name="num12" />
          
          </td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='soth12' value='0'>";
				echo  "<input type='hidden' size='8' name='num12' />";
			}
			
			
		  ?>
          

		  
                                    <tr id='bgg'>
                                                              <td></td> <td width="60%">
                              <input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td> 
                                                        <td width="18%"></td></tr>
          </form>           
                                              </table>
                                        
                                            </td>
                                                
                                                
                                                
                                                
                                            
                                        
                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                    
        
        
        </div>
<?php
	
	mysql_close($schoolcon);
	?>				
</body>
</html>